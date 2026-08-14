const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('path');
const url = require('url');
const { spawn } = require('child_process');
const fs = require('fs');
const zmq = require('zeromq');

let mainWindow;
let pythonProcess = null;
let isPythonCodeRunning = false;
let facialEmotionProcess = null;

async function setupZeroMQ(port, channel) {
    const sock = new zmq.Subscriber();
    sock.connect(`tcp://localhost:${port}`);
    sock.subscribe('');
    try {
        for await (const [msg] of sock) {
            mainWindow.webContents.send(channel, msg.toString());
        }
    } catch (err) {
        console.error(`Failed to receive message: ${err}`);
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1350,
        height: 990,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            enableRemoteModule: false,
        }
    });

    mainWindow.loadURL(url.format({
        pathname: path.join(__dirname, 'src', 'HTML', 'home.html'),
        protocol: 'file:',
        slashes: true
    }));

    mainWindow.on('closed', () => {
        if (pythonProcess) {
            pythonProcess.kill();
        }
        if (facialEmotionProcess) {
            facialEmotionProcess.kill();
        }
        mainWindow = null;
    });

    setupZeroMQ(5555, 'video-frame'); 
    setupZeroMQ(5556, 'emotion-video-frame'); 
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => app.quit());

app.on('activate', () => {
    if (mainWindow === null) createWindow();
});

ipcMain.on('register-user', (event, args) => {
    const { name, image } = args;
    const tempImagePath = path.join(app.getPath('temp'), `${name}.png`);

    fs.writeFile(tempImagePath, image.split(',')[1], 'base64', (err) => {
        if (err) {
            console.error(err);
            return;
        }

        const pythonProcess = spawn('python', ['facial recognition.py', 'register', name, tempImagePath]);

        pythonProcess.stdout.on('data', (data) => {
            console.log(`From Python: ${data}`);
        });

        pythonProcess.stderr.on('data', (data) => {
            console.error(`From Python Error: ${data}`);
        });

        pythonProcess.on('close', (code) => {
            event.reply('registration-complete', `Registration process exited with code ${code}`);
            fs.unlink(tempImagePath, (err) => {
                if (err) console.error(`Failed to delete temp image: ${err}`);
            });
        });
    });
});

ipcMain.on('delete-user-data', (event, name) => {
    const pythonProcess = spawn('python', ['facial recognition.py', 'delete', name]);

    pythonProcess.on('close', (code) => {
        event.reply('deletion-complete', `Deletion process exited with code ${code}`);
        if (mainWindow) {
            mainWindow.reload();
        }
    });
});

ipcMain.on('login-user', (event, args) => {
    const { image } = args;
    const tempImagePath = path.join(app.getPath('temp'), 'login_image.png');

    fs.writeFile(tempImagePath, image.split(',')[1], 'base64', (err) => {
        if (err) {
            console.error("Error writing file:", err);
            mainWindow.loadURL(`file://${path.join(__dirname, 'src', 'HTML', 'error.html')}`);
            return;
        }

        const pythonProcess = spawn('python', ['facial recognition.py', 'login', tempImagePath]);

        let dataString = '';
        pythonProcess.stdout.on('data', (data) => {
            dataString += data.toString();
        });

        pythonProcess.on('close', (code) => {
            if (code !== 0) {
                console.error(`Python process exited with code ${code}`);
                mainWindow.loadURL(`file://${path.join(__dirname, 'src', 'HTML', 'error.html')}`);
            } else {
                try {
                    const data = JSON.parse(dataString);
                    if (data.success) {
                        mainWindow.loadURL(`file://${path.join(__dirname, 'src', 'HTML', 'main.html')}`);
                    } else {
                        mainWindow.loadURL(`file://${path.join(__dirname, 'src', 'HTML', 'error.html')}`);
                    }
                } catch (error) {
                    console.error("Failed to parse JSON:", dataString);
                    mainWindow.loadURL(`file://${path.join(__dirname, 'src', 'HTML', 'error.html')}`);
                }
            }

            fs.stat(tempImagePath, (statErr) => {
                if (!statErr) {
                    fs.unlink(tempImagePath, (unlinkErr) => {
                        if (unlinkErr) {
                            console.error(`Failed to delete temp image: ${unlinkErr}`);
                        }
                    });
                }
            });
        });
    });
});

ipcMain.on('start-python-code', (event) => {
    if (!isPythonCodeRunning) {
        pythonProcess = spawn('python', ['age & gender.py']);
        isPythonCodeRunning = true;
        pythonProcess.stdout.on('data', (data) => console.log(`Python Output: ${data}`));
        pythonProcess.stderr.on('data', (data) => console.error(`Python Error: ${data}`));
        pythonProcess.on('close', (code) => {
            console.log(`Python process exited with code ${code}`);
            isPythonCodeRunning = false;
        });
    }
});

ipcMain.on('stop-python-code', (event) => {
    if (isPythonCodeRunning && pythonProcess) {
        pythonProcess.kill();
        pythonProcess.on('error', (err) => {
            console.error('Failed to kill Python process:', err);
            event.reply('python-stopped', { success: false, error: err.message });
        });
    }
});

ipcMain.on('start-facial-emotion-detection', (event) => {
    if (!isPythonCodeRunning) {
        facialEmotionProcess = spawn('python', ['facial emotion.py']);
        isPythonCodeRunning = true;
        facialEmotionProcess.stdout.on('data', (data) => {
            console.log(`Facial Emotion Python Output: ${data}`);
        });
        facialEmotionProcess.stderr.on('data', (data) => {
            console.error(`Facial Emotion Python Error: ${data}`);
        });
        facialEmotionProcess.on('close', (code) => {
            console.log(`Facial emotion detection process has stopped with code ${code}`);
            isPythonCodeRunning = false;
        });
    }
});

ipcMain.on('stop-facial-emotion-detection', (event) => {
    if (isPythonCodeRunning && facialEmotionProcess) {
        facialEmotionProcess.kill();
        facialEmotionProcess.on('close', () => {
            isPythonCodeRunning = false;
            event.reply('facial-emotion-stopped');
        });
    }
});