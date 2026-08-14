import cv2
import numpy as np
import zmq
import base64
import os
import sys
import io
from keras.models import load_model

os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'
import tensorflow as tf  

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

model = load_model('model_file_30epochs.h5', compile=False)

video = cv2.VideoCapture(0)

face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')

context = zmq.Context()
socket = context.socket(zmq.PUB)
socket.bind("tcp://*:5556")

def preprocess_face(face_img):
    resized = cv2.resize(face_img, (48, 48))
    normalized = resized / 255.0
    reshaped = np.expand_dims(normalized, axis=0)
    reshaped = np.expand_dims(reshaped, axis=3)  
    return reshaped
w
def predict_emotion(face_img):
    processed_face = preprocess_face(face_img)
    result = model.predict(processed_face)
    label_index = np.argmax(result)
    return label_index

labels_dict = {0: 'Angry', 1: 'Disgust', 2: 'Fear', 3: 'Happy', 4: 'Neutral', 5: 'Sad', 6: 'Surprise'}

try:
    while True:
        ret, frame = video.read()
        if not ret:
            break

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        faces = face_cascade.detectMultiScale(gray, 1.1, 4)

        for (x, y, w, h) in faces:
            face_img = gray[y:y+h, x:x+w]
            emotion_index = predict_emotion(face_img)
            emotion_label = labels_dict[emotion_index]
            cv2.rectangle(frame, (x, y), (x+w, y+h), (255, 0, 0), 2)
            cv2.putText(frame, emotion_label, (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
            break  

       
        _, buffer = cv2.imencode('.jpg', frame)
        jpg_as_text = base64.b64encode(buffer).decode('utf-8')
        socket.send_string(jpg_as_text)

except Exception as e:
    print(f"An error occurred: {e}")

finally:
    video.release()
    cv2.destroyAllWindows() 
    socket.close()
    context.term()
