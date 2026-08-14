import sys
import os
import pickle
import json
import traceback
from PIL import Image
import face_recognition
from pathlib import Path

def setup_directories_and_files(base_dir):
    images_dir = os.path.join(base_dir, 'images')
    known_faces_file = os.path.join(base_dir, 'known_faces.pickle')

    Path(images_dir).mkdir(parents=True, exist_ok=True)
    
    if not os.path.exists(known_faces_file):
        with open(known_faces_file, 'wb') as f:
            pickle.dump([], f)

def register_user(name, image_path, base_dir):
    if not image_path.lower().endswith(('.png', '.jpg', '.jpeg')):
        print("Error: Unsupported file format.")
        return

    try:
        image = Image.open(image_path)
        image_file_path = os.path.join(base_dir, 'images', f"{name}.png")
        image.save(image_file_path)
        print(f"Image saved successfully at {image_file_path}")

        update_face_encodings(base_dir, name, image_file_path)
    except Exception as e:
        print(f"Error: An unexpected error occurred while processing the image: {e}")

def update_face_encodings(base_dir, name, image_path):
    known_faces_file = os.path.join(base_dir, 'known_faces.pickle')
    
    image = face_recognition.load_image_file(image_path)
    encodings = face_recognition.face_encodings(image)
    if encodings:
        with open(known_faces_file, 'rb') as f:
            known_faces = pickle.load(f)
        known_faces.append((name, encodings[0]))
        with open(known_faces_file, 'wb') as f:
            pickle.dump(known_faces, f)

def login_user(base_dir, image_path):
    known_faces_file = os.path.join(base_dir, 'known_faces.pickle')
    with open(known_faces_file, 'rb') as f:
        known_faces = pickle.load(f)
    
    frame = face_recognition.load_image_file(image_path)
    face_locations = face_recognition.face_locations(frame)
    face_encodings = face_recognition.face_encodings(frame, face_locations)

    for face_encoding in face_encodings:
        matches = face_recognition.compare_faces([f[1] for f in known_faces], face_encoding)
        if any(matches):
            best_match_index = matches.index(True)
            name = known_faces[best_match_index][0]
            return {'success': True, 'message': f"Login successful, welcome back {name}!", 'user': name}
    
    return {'success': False, 'message': "No matching face found."}

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    setup_directories_and_files(base_dir)

    try:
        command = sys.argv[1]
        if command == "register" and len(sys.argv) >= 4:
            name = sys.argv[2]
            image_path = sys.argv[3]
            register_user(name, image_path, base_dir)
            result = {'success': True, 'message': 'Registration successful'}
        elif command == "login" and len(sys.argv) >= 3:
            image_path = sys.argv[2]
            result = login_user(base_dir, image_path)
        else:
            raise ValueError("Invalid command or number of arguments")
        
        print(json.dumps(result)) 
    except Exception as e:
        error_response = json.dumps({
            "success": False,
            "error": str(e),
            "traceback": traceback.format_exc()
        })
        print(error_response)
        sys.exit(1)  

if __name__ == "__main__":
    main()
