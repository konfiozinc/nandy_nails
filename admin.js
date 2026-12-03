'use strict';
/**
 * Panel de administración — POSTRES SNOOPY
 *
 * Edita la carta completa: portada, contacto y redes, nosotros y productos.
 * Guarda en Firebase RTDB (nodo /snoopy/contenido) y la página pública lo lee
 * de ahí, con `data.json` como respaldo si la red falla.
 *
 * DOS REGLAS QUE NO SE PUEDEN ROMPER (por eso están en el código, no en un
 * comentario suelto):
 *  1. `precio` se guarda como NÚMERO entero. El carrito suma con él; un string
 *     lo rompería aunque el frontend lo tolere.
 *  2. El `id` de un producto NO se edita: los carritos ya guardados en los
 *     navegadores de los clientes lo referencian. Renombrarlo dejaría pedidos
 *     en curso apuntando a un producto inexistente.
 */
(function () {
  var cfg = window.ADMIN_CONFIG;
  var auth = null;
  var db = null;
  var DOC = null;
  var sinConexion = false;
  var sucio = false;
  var temporizador = null;

  var PRECIO_MAX = 10000000;   // mismo techo que precioValido() en script.js

  function $(id) { return document.getElementById(id); }
  function clonar(o) { return JSON.parse(JSON.stringify(o)); }
  function texto(s) { return String(s == null ? '' : s).trim(); }

  function toast(t) {
    var el = $('toast');
    el.textContent = t;
    el.classList.add('visible');
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { el.classList.remove('visible'); }, 2600);
  }
  function estado(t, tipo) {
    var e = $('estado');
    e.textContent = t || '';
    e.className = 'estado' + (tipo ? ' ' + tipo : '');
  }
  function marcarSucio() { sucio = true; estado('Cambios sin guardar', ''); }

  /* ============================== FIREBASE ============================== */
  function iniciarFirebase() {
    if (typeof firebase === 'undefined') {
      $('loginError').textContent = 'No se pudo cargar Firebase. Revisa tu conexión y recarga.';
      return false;
    }
    firebase.initializeApp(cfg.firebase);
    auth = firebase.auth();
    db = firebase.database();
    return true;
  }

  function cargar() {
    estado('Cargando carta…');
    db.ref(cfg.ruta).once('value')
      .then(function (snap) {
        sinConexion = false;
        var v = snap.val();
        if (v) return JSON.parse(JSON.stringify(v));
        return leerRespaldo();   // primer arranque: se siembra con data.json
      })
      .catch(function () {
        sinConexion = true;
        return leerRespaldo();
      })
      .then(function (doc) {
        DOC = normalizar(doc);
        pintar();
        estado(sinConexion ? 'Modo local (sin conexión)' : 'Carta cargada', sinConexion ? '' : 'ok');
        sucio = false;
      })
      .catch(function (e) { estado('No se pudo cargar: ' + e.message, 'error'); });
  }

  function leerRespaldo() {
    return fetch(cfg.respaldo, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('no se pudo leer ' + cfg.respaldo);
      return r.json();
    });
  }

  function normalizar(doc) {
    var d = clonar(doc || {});
    d.marca = d.marca || {};
    d.contacto = d.contacto || {};
    d.nosotros = d.nosotros || {};
    d.redes = Array.isArray(d.redes) ? d.redes : [];
    d.diferenciales = Array.isArray(d.diferenciales) ? d.diferenciales : [];
    d.productos = Array.isArray(d.productos) ? d.productos : [];
    // El precio siempre numérico al entrar (por si la nube trae un string).
    d.productos.forEach(function (p) { p.precio = Number(p.precio) || 0; });
    return d;
  }

  /* =============================== PINTAR =============================== */
  function pintar() {
    var campos = document.querySelectorAll('[data-campo]');
    for (var i = 0; i < campos.length; i++) {
      var ruta = campos[i].getAttribute('data-campo').split('.');
      var v = DOC;
      for (var j = 0; j < ruta.length && v; j++) v = v[ruta[j]];
      campos[i].value = v === undefined || v === null ? '' : v;
    }
    pintarRedes();
    pintarDifs();
    pintarProductos();
  }

  function boton(txt, etiqueta, accion, clase) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + (clase || 'btn-sec');
    b.textContent = txt;
    if (etiqueta) b.setAttribute('aria-label', etiqueta);
    b.addEventListener('click', accion);
    return b;
  }
  function campo(etiqueta, valor, alCambiar, opciones) {
    opciones = opciones || {};
    var caja = document.createElement('div');
    var l = document.createElement('label');
    l.textContent = etiqueta;
    caja.appendChild(l);
    var el = document.createElement(opciones.multilinea ? 'textarea' : 'input');
    el.value = valor === undefined || valor === null ? '' : valor;
    if (opciones.tipo) el.type = opciones.tipo;
    if (opciones.soloLectura) el.disabled = true;
    if (opciones.min !== undefined) el.min = opciones.min;
    if (opciones.paso) el.step = opciones.paso;
    if (opciones.entrada) el.inputMode = opciones.entrada;
    el.addEventListener('input', function () { alCambiar(el.value); });
    caja.appendChild(el);
    if (opciones.ayuda) {
      var p = document.createElement('p');
      p.className = 'aviso';
      p.textContent = opciones.ayuda;
      caja.appendChild(p);
    }
    return caja;
  }
  function mover(lista, idx, delta) {
    var d = idx + delta;
    if (d < 0 || d >= lista.length) return;
    var t = lista[idx]; lista[idx] = lista[d]; lista[d] = t;
    pintar(); marcarSucio();
  }

  function pintarRedes() {
    var cont = $('lista-redes');
    cont.innerHTML = '';
    DOC.redes.forEach(function (r, idx) {
      var caja = document.createElement('div');
      caja.className = 'item';
      var cab = document.createElement('header');
      var s = document.createElement('strong');
      s.textContent = (r.nombre || r.id || 'Red') + ' (' + (r.id || '') + ')';
      cab.appendChild(s);
      caja.appendChild(cab);
      caja.appendChild(campo('Enlace', r.url, function (v) { r.url = v; marcarSucio(); },
        { ayuda: 'Vacío = esa red no se muestra en la página.' }));
      cont.appendChild(caja);
      void idx;
    });
  }

  function pintarDifs() {
    var cont = $('lista-difs');
    cont.innerHTML = '';
    DOC.diferenciales.forEach(function (d, idx) {
      var caja = document.createElement('div');
      caja.className = 'item';
      var cab = document.createElement('header');
      var s = document.createElement('strong');
      s.textContent = 'Punto ' + (idx + 1);
      cab.appendChild(s);
      var acc = document.createElement('div');
      acc.className = 'acciones';
      acc.appendChild(boton('↑', 'Subir', function () { mover(DOC.diferenciales, idx, -1); }));
      acc.appendChild(boton('↓', 'Bajar', function () { mover(DOC.diferenciales, idx, 1); }));
      acc.appendChild(boton('Eliminar', 'Eliminar este punto', function () {
        DOC.diferenciales.splice(idx, 1); pintar(); marcarSucio();
      }, 'btn-peligro'));
      cab.appendChild(acc);
      caja.appendChild(cab);
      caja.appendChild(campo('Icono', d.ico, function (v) { d.ico = v; marcarSucio(); }));
      caja.appendChild(campo('Título', d.titulo, function (v) { d.titulo = v; marcarSucio(); }));
      caja.appendChild(campo('Texto', d.texto, function (v) { d.texto = v; marcarSucio(); }));
      cont.appendChild(caja);
    });
  }

  function pintarProductos() {
    var cont = $('lista-productos');
    cont.innerHTML = '';
    DOC.productos.forEach(function (p, idx) {
      var caja = document.createElement('div');
      caja.className = 'item';

      var cab = document.createElement('header');
      var s = document.createElement('strong');
      s.textContent = (idx + 1) + '. ' + (p.nombre || 'Producto sin nombre');
      cab.appendChild(s);
      var acc = document.createElement('div');
      acc.className = 'acciones';
      acc.appendChild(boton('↑', 'Subir', function () { mover(DOC.productos, idx, -1); }));
      acc.appendChild(boton('↓', 'Bajar', function () { mover(DOC.productos, idx, 1); }));
      acc.appendChild(boton('Eliminar', 'Eliminar este producto', function () {
        if (!confirm('¿Eliminar «' + (p.nombre || 'producto') + '»? Dejará de estar en la carta al guardar.')) return;
        DOC.productos.splice(idx, 1); pintar(); marcarSucio();
      }, 'btn-peligro'));
      cab.appendChild(acc);
      caja.appendChild(cab);

      // El id NO se edita (rompería los carritos ya guardados).
      caja.appendChild(campo('Identificador (no se puede cambiar)', p.id, function () {}, {
        soloLectura: true,
        ayuda: 'Se usa para reconocer el producto en los pedidos. Por eso no se edita.'
      }));

      caja.appendChild(campo('Nombre en la carta', p.nombre, function (v) { p.nombre = v; marcarSucio(); }));
      caja.appendChild(campo('Nombre completo', p.nombreCompleto, function (v) { p.nombreCompleto = v; marcarSucio(); }));
      caja.appendChild(campo('Descripción', p.descripcion, function (v) { p.descripcion = v; marcarSucio(); }, { multilinea: true }));
      caja.appendChild(campo('Precio en pesos (sin puntos)', p.precio, function (v) {
        // Se guarda como NÚMERO entero; el carrito suma con él.
        p.precio = v === '' ? 0 : Math.trunc(Number(String(v).replace(/[^\d]/g, '')));
        marcarSucio();
      }, { tipo: 'number', min: 1, paso: '1', entrada: 'numeric' }));
      caja.appendChild(campo('Alérgenos (separados por coma)', (p.alergenos || []).join(', '), function (v) {
        p.alergenos = v.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        marcarSucio();
      }));

      var et = document.createElement('label');
      et.textContent = 'Foto';
      caja.appendChild(et);
      var vista = document.createElement('div');
      vista.className = 'vista-img';
      if (p.imagen) {
        var im = document.createElement('img');
        im.src = p.imagen; im.alt = 'Foto actual';
        vista.appendChild(im);
      } else {
        var sin = document.createElement('div');
        sin.className = 'sin'; sin.textContent = 'Sin foto';
        vista.appendChild(sin);
      }
      vista.appendChild(boton('Quitar', 'Quitar la foto', function () {
        p.imagen = ''; pintarProductos(); marcarSucio();
      }, 'btn-peligro'));
      caja.appendChild(vista);

      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.style.marginTop = '.5rem';
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        toast('Subiendo foto…');
        subirCloudinary(f).then(function (url) {
          p.imagen = url; pintarProductos(); marcarSucio(); toast('Foto subida');
        }).catch(function (e) { toast('Error al subir: ' + e.message); });
      });
      caja.appendChild(inp);

      cont.appendChild(caja);
    });
  }

  /* ============================= CLOUDINARY ============================= */
  function subirCloudinary(archivo) {
    var datos = new FormData();
    datos.append('file', archivo);
    datos.append('upload_preset', cfg.cloudinary.uploadPreset);
    return fetch('https://api.cloudinary.com/v1_1/' + cfg.cloudinary.cloudName + '/image/upload', {
      method: 'POST', body: datos
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || 'Cloudinary rechazó la imagen');
        return d.secure_url;
      });
  }

  /* =============================== GUARDAR =============================== */
  function recoger() {
    var campos = document.querySelectorAll('[data-campo]');
    for (var i = 0; i < campos.length; i++) {
      var ruta = campos[i].getAttribute('data-campo').split('.');
      var obj = DOC;
      for (var j = 0; j < ruta.length - 1; j++) obj = obj[ruta[j]];
      obj[ruta[ruta.length - 1]] = campos[i].value;
    }
    DOC.contacto.whatsapp = texto(DOC.contacto.whatsapp).replace(/\D/g, '');
  }

  /** Devuelve una lista de errores; vacía significa que se puede guardar. */
  function validar() {
    var errores = [];
    if (DOC.contacto.whatsapp.length < 10) errores.push('El WhatsApp debe tener al menos 10 dígitos.');
    if (!texto(DOC.marca.nombre)) errores.push('Falta el nombre del negocio.');
    if (!DOC.productos.length) errores.push('Debe haber al menos un producto.');

    var vistos = {};
    DOC.productos.forEach(function (p, i) {
      var n = i + 1;
      if (!texto(p.id)) errores.push('Producto ' + n + ': falta el identificador.');
      if (vistos[p.id]) errores.push('Producto ' + n + ': identificador repetido («' + p.id + '»).');
      vistos[p.id] = true;
      if (!texto(p.nombre)) errores.push('Producto ' + n + ': falta el nombre.');
      var precio = Number(p.precio);
      if (!Number.isInteger(precio) || precio <= 0 || precio > PRECIO_MAX) {
        errores.push('Producto ' + n + ' («' + (p.nombre || 'sin nombre') + '»): el precio debe ser un número entero entre 1 y ' + PRECIO_MAX + '.');
      }
    });
    return errores;
  }

  function guardar() {
    // Si se pulsa antes de que termine la carga, DOC aún es nulo y recoger()
    // reventaría: se avisa en vez de fallar en silencio.
    if (!DOC) {
      estado('La carta todavía se está cargando. Espera un segundo.', 'error');
      toast('Espera: la carta aún carga');
      return;
    }
    recoger();
    if (sinConexion) {
      estado('Sin conexión: no se puede publicar', 'error');
      toast('No hay conexión con el servidor');
      return;
    }
    var errores = validar();
    if (errores.length) {
      estado(errores[0], 'error');
      toast(errores.length === 1 ? errores[0] : errores.length + ' cosas por corregir');
      return;
    }
    DOC.actualizado = new Date().toISOString().slice(0, 10);
    estado('Guardando…');
    db.ref(cfg.ruta).set(JSON.parse(JSON.stringify(DOC)))
      .then(function () {
        sucio = false;
        estado('Guardado ✓ publicado', 'ok');
        toast('Carta publicada');
      })
      .catch(function (e) {
        estado('No se pudo guardar: ' + e.message, 'error');
        toast('Error al guardar');
      });
  }

  function descargarCopia() {
    if (!DOC) { toast('Espera: la carta aún carga'); return; }
    recoger();
    var blob = new Blob([JSON.stringify(DOC, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'snoopy-carta-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ============================ CONTRASEÑA ============================ */
  function abrirClave() {
    $('claveError').textContent = ''; $('claveOk').textContent = '';
    $('formClave').reset(); $('modalClave').hidden = false; $('clave-actual').focus();
  }
  function cerrarClave() { $('modalClave').hidden = true; }

  function cambiarClave(e) {
    if (e) e.preventDefault();
    var err = $('claveError'), ok = $('claveOk');
    err.textContent = ''; ok.textContent = '';
    var actual = $('clave-actual').value, nueva = $('clave-nueva').value, rep = $('clave-repetir').value;
    var u = auth && auth.currentUser;
    if (!u) { err.textContent = 'La sesión se cerró. Vuelve a entrar.'; return; }
    if (!actual) { err.textContent = 'Escribe tu contraseña actual.'; return; }
    if (nueva.length < 8) { err.textContent = 'La contraseña nueva debe tener al menos 8 caracteres.'; return; }
    if (nueva !== rep) { err.textContent = 'Las dos contraseñas nuevas no coinciden.'; return; }
    if (nueva === actual) { err.textContent = 'La contraseña nueva debe ser distinta de la actual.'; return; }

    var b = $('btnCambiarClave');
    b.disabled = true; b.textContent = 'Cambiando…';
    u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, actual))
      .then(function () { return u.updatePassword(nueva); })
      .then(function () {
        $('formClave').reset();
        ok.textContent = 'Contraseña cambiada ✓ Úsala la próxima vez.';
        toast('Contraseña actualizada');
        setTimeout(cerrarClave, 2400);
      })
      .catch(function (e2) {
        var m = {
          'auth/wrong-password': 'La contraseña actual no es correcta.',
          'auth/invalid-credential': 'La contraseña actual no es correcta.',
          'auth/weak-password': 'La contraseña nueva es demasiado débil.',
          'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
          'auth/network-request-failed': 'Sin conexión. Revisa tu internet.'
        }[e2.code];
        err.textContent = m || ('No se pudo cambiar: ' + e2.message);
      })
      .then(function () { b.disabled = false; b.textContent = 'Cambiar contraseña'; });
  }

  /* =============================== SESIÓN =============================== */
  function entrar(email, clave) {
    $('loginError').textContent = '';
    $('btnEntrar').disabled = true;
    auth.signInWithEmailAndPassword(email, clave)
      .catch(function (e) {
        var m = {
          'auth/invalid-email': 'Ese correo no parece válido.',
          'auth/user-not-found': 'No existe una cuenta con ese correo.',
          'auth/wrong-password': 'La contraseña no es correcta.',
          'auth/invalid-credential': 'Correo o contraseña incorrectos.',
          'auth/too-many-requests': 'Demasiados intentos. Espera un momento.'
        }[e.code];
        $('loginError').textContent = m || ('No se pudo entrar: ' + e.message);
      })
      .then(function () { $('btnEntrar').disabled = false; });
  }

  function alCambiarSesion(u) {
    if (!u) {
      $('login').style.display = 'grid';
      $('panel').style.display = 'none';
      DOC = null;
      return;
    }
    var correo = (u.email || '').toLowerCase();
    var permitidos = (cfg.adminEmails || []).map(function (x) { return x.toLowerCase(); });
    if (permitidos.length && permitidos.indexOf(correo) === -1) {
      $('login').style.display = 'grid';
      $('panel').style.display = 'none';
      $('loginError').textContent = 'La cuenta ' + u.email + ' no tiene permiso para editar esta carta.';
      auth.signOut();
      return;
    }
    $('login').style.display = 'none';
    $('panel').style.display = 'block';
    $('quien').textContent = u.email;
    cargar();
  }

  /* =============================== ARRANQUE =============================== */
  document.addEventListener('DOMContentLoaded', function () {
    if (!iniciarFirebase()) return;

    $('formLogin').addEventListener('submit', function (e) {
      e.preventDefault();
      entrar($('email').value.trim(), $('password').value);
    });
    $('btnSalir').addEventListener('click', function () {
      if (sucio && !confirm('Hay cambios sin guardar. ¿Salir igualmente?')) return;
      auth.signOut();
    });
    $('btnGuardar').addEventListener('click', guardar);
    $('btnDescargar').addEventListener('click', descargarCopia);

    $('btnClave').addEventListener('click', abrirClave);
    $('btnCancelarClave').addEventListener('click', cerrarClave);
    $('formClave').addEventListener('submit', cambiarClave);
    $('modalClave').addEventListener('click', function (e) { if (e.target === this) cerrarClave(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarClave(); });

    $('btnAddProducto').addEventListener('click', function () {
      // Id nuevo y único: la fecha basta aquí y no puede chocar con los actuales.
      DOC.productos.push({
        id: 'prod-' + Date.now(), nombre: 'Producto nuevo', nombreCompleto: 'Producto nuevo',
        descripcion: '', precio: 0, alergenos: [], imagen: ''
      });
      pintarProductos(); marcarSucio();
    });

    document.querySelectorAll('[data-campo]').forEach(function (inp) {
      inp.addEventListener('input', marcarSucio);
    });

    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.tab').forEach(function (t) { t.setAttribute('aria-selected', 'false'); });
        document.querySelectorAll('.seccion').forEach(function (s) { s.classList.remove('activa'); });
        tab.setAttribute('aria-selected', 'true');
        $('sec-' + tab.getAttribute('data-tab')).classList.add('activa');
      });
    });

    window.addEventListener('beforeunload', function (e) {
      if (!sucio) return;
      e.preventDefault();
      e.returnValue = '';
    });

    auth.onAuthStateChanged(alCambiarSesion);
  });
})();
