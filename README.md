# GymFit — rutina, pesos y agua (PWA + Firebase)

## Archivos
| Archivo | Qué es |
|---|---|
| `index.html` | Página principal |
| `styles.css` | Estilos |
| `app.js` | Lógica: login, rutina, cronómetro, agua, progreso, recordatorios |
| `routine.js` | **Tu rutina semanal**: edita aquí ejercicios, series y alternativas |
| `firebase-config.js` | Aquí pegas la config de tu proyecto Firebase |
| `sw.js`, `manifest.json`, `icons/` | Para instalarla en el iPhone como app |
| `firestore.rules`, `firebase.json` | Reglas de seguridad y hosting |

## 1. Crear el proyecto en Firebase
1. Ve a https://console.firebase.google.com → **Agregar proyecto** (ej. `gymfit-diego`).
2. **Authentication** → Comenzar → **Correo electrónico/contraseña** → Habilitar.
3. **Firestore Database** → Crear base de datos → modo producción → región `southamerica-east1` (São Paulo) o `us-east1`.
4. **Configuración del proyecto** (⚙️) → Tus apps → icono `</>` (Web) → registra la app → copia el objeto `firebaseConfig` y pégalo en `firebase-config.js`.

## 2. Publicar (Firebase Hosting, gratis)
```bash
npm install -g firebase-tools
firebase login
cd gymfit
firebase use --add          # elige tu proyecto
firebase deploy             # sube la web y las reglas de Firestore
```
Te dará una URL tipo `https://gymfit-diego.web.app`.

## 3. Instalar en el iPhone
1. Abre la URL en **Safari** (entra sola, sin login).
2. Botón **Compartir** → **Agregar a pantalla de inicio**.
3. Abre GymFit desde el icono → Perfil → **Activar notificaciones**.

## 4. Recordatorios con la app cerrada
iPhone no deja que una web lance avisos programados sin un servidor. La solución simple y confiable:
1. En la app de **Calendario** crea un calendario llamado **GymFit**.
2. En **Safari** (no desde el icono) → Perfil → **Agregar recordatorios al Calendario** → *Agregar todo* → elige el calendario GymFit.
3. Te avisará cada hora (8:00–22:00) con agua + una frase motivadora distinta, y del gym a las 7:45 de lunes a sábado.
4. Si cambias horarios: borra el calendario GymFit y repite.

Con la app abierta, además te salen avisos dentro de la app.

## Datos en Firestore
```
users/{uid}                    → perfil (peso, meta, horarios)
users/{uid}/sessions/{fecha}   → entrenamiento del día (ejercicios, series kg×reps, duración, cardio)
users/{uid}/water/{fecha}      → agua del día
users/{uid}/weights/{fecha}    → registro de peso corporal
```

## Imágenes
Fotos de ejercicios de [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (dominio público), en la carpeta `img/`.

## Frases
Edita o agrega frases en `phrases.js`. Se pueden apagar en Perfil.
