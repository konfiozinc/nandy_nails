// Configuración del panel de administración — POSTRES SNOOPY
//
// Mismo patrón que SAMEM: proyecto Firebase compartido `el-titi-menu`, con un
// namespace propio (`snoopy`). Las imágenes van a Cloudinary, nunca a Firebase
// Storage (regla de la agencia).
window.ADMIN_CONFIG = {
  nombre: 'Postres Snoopy',
  ruta: 'snoopy/contenido',
  color: '#e63950',
  respaldo: 'data.json',          // documento local de arranque
  cloudinary: { cloudName: 'f07x0wga', uploadPreset: 'menu-digital' },
  // Correos con permiso de escritura. DEBE coincidir con database.rules.json.
  // konfiozinc@gmail.com entra como cuenta provisional de la agencia.
  adminEmails: ['konfiozinc@gmail.com', 'damoa1510@gmail.com'],
  firebase: {
    apiKey: 'AIzaSyDHWE3OJMspi_z0CKPv8mjvjI7igum98rs',
    authDomain: 'el-titi-menu.firebaseapp.com',
    databaseURL: 'https://el-titi-menu-default-rtdb.firebaseio.com',
    projectId: 'el-titi-menu',
    storageBucket: 'el-titi-menu.firebasestorage.app',
    messagingSenderId: '903648110789',
    appId: '1:903648110789:web:6ac58748862dfeb5a568ac'
  }
};
