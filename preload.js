const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld(
    'electron', 
    {
        send: (channel, data) => {
            const validSendChannels = [
                'start-python-code', 
                'stop-python-code',  
                'start-facial-emotion-detection', 
                'stop-facial-emotion-detection',  
                'login-user', 
                'register-user', 
                'delete-user-data' 
            ];
            if (validSendChannels.includes(channel)) {
                ipcRenderer.send(channel, data);
            }
        },
        receive: (channel, func) => {
            const validReceiveChannels = [
                'video-frame', 
                'login-complete', 
                'registration-complete',
                'deletion-complete', 
                'emotion-video-frame',
                'login-response', 
                'age-gender-detection-result', 
                'face-data', 
                'facial-emotion-stopped' 
            ];
            if (validReceiveChannels.includes(channel)) {
                ipcRenderer.on(channel, (event, ...args) => func(...args));
            }
        }
    }
);
