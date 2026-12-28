/* Conexión de esta app con su proyecto de Firebase.
   Estos valores no son una clave secreta: solo dicen cuál es el proyecto. Lo que protege los datos
   es la entrada con correo y clave, más las reglas de Firestore (ver firestore.rules). */
window.CAJA_CONFIG = {
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  }
};
