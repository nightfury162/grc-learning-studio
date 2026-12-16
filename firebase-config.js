// Replace the empty object with the Firebase WEB app configuration from Project settings.
// This is public client configuration, NOT an Admin SDK service account or private key.
window.FIREBASE_CONFIG = {
 <script type="module">
  // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  const firebaseConfig = {
    apiKey: "AIzaSyBJT2BkN6Qa0z8J2ZCgnO0gPjm5Db2Zntk",
    authDomain: "grc-learning-studio.firebaseapp.com",
    projectId: "grc-learning-studio",
    storageBucket: "grc-learning-studio.firebasestorage.app",
    messagingSenderId: "1061925169609",
    appId: "1:1061925169609:web:58f890d435dac555c9e018"
  };

  // Initialize Firebase
  const app = initializeApp(firebaseConfig);
</script>
};
