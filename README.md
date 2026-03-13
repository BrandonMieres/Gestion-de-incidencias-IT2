# 🛡️ Service Desk - Gestión de Incidencias IT

Bienvenido a **Service Desk**, una aplicación web moderna orientada a la gestión y seguimiento de incidencias IT mediante un sistema de tickets.

🔗 **Repositorio:** [https://github.com/BrandonMieres/Gestion-de-incidencias-IT2.git](https://github.com/BrandonMieres/Gestion-de-incidencias-IT2.git)

Este proyecto ha sido desarrollado como una **práctica integradora**. Su propósito es demostrar la creación de un sistema web completo (Frontend + API Backend) combinando un diseño de alta calidad con lógica de negocio funcional y medidas de seguridad.

> ⚠️ **Nota Importante sobre la Base de Datos:**
> Al ser un proyecto de práctica y prototipado, el almacenamiento de datos se simula mediante **archivos JSON locales** (`users.json` y `tickets.json`). En un entorno real de producción, esta simulación es inviable por temas de concurrencia y escalabilidad, y la capa de datos **debería ser reemplazada por un motor de base de datos real** (como PostgreSQL, MongoDB o MySQL).

---

## ✨ Características y Funciones Principales

### 🎨 Interfaz Premium y Fácil de Usar ("Glassmorphism")
La aplicación cuenta con una interfaz de usuario moderna, limpia, y estéticamente atractiva, diseñada para que cualquier empleado pueda reportar un problema fácilmente sin curva de aprendizaje.
- **Notificaciones Toast:** Feedback animado y no intrusivo (éxitos y errores emergentes), reemplazando los prehistóricos `alert()`.
- **Loading Spinners:** Los botones muestran indicadores de carga internos durante el procesamiento de datos, bloqueando la interfaz para evitar dobles envíos accidentales.

### 🔐 Sistema de Autenticación y Control de Roles
El acceso está protegido usando **JWT (JSON Web Tokens)** y contraseñas hasheadas con **bcryptjs**.
- **Registro/Login Seguro:** Los empleados se registran con su información y departamento.
- **Dos Roles Diferenciados:**
  - 👤 **Usuario Estándar:** Solo puede crear incidencias y dar seguimiento/editar **sus propios** tickets.
  - 👑 **Administrador:** Tiene una vista global de todos los tickets del sistema y capacidades exclusivas de generación de reportes.

### 🎫 Gestión de Incidencias (Sistema CRUD)
Ciclo de vida completo de un problema IT:
- **Creación:** Categorización automática (Hardware, Software, Red) y priorización (Leve, Media, Urgente).
- **Flujos de Estado:** Seguimiento del problema por etapas (`Abierto` ➔ `Solucionado` ➔ `Finalizado`).
- **Organización Visual:** Separación clara entre incidencias pendientes y el historial de incidencias completadas.

### 📊 Exportación Automática a Excel (Reportes)
Función exclusiva para Administradores que permite generar cierres mensuales.
- Crea y descarga automáticamente un archivo `.xlsx`.
- **Gráficos Dinámicos:** El Excel incluye gráficos de barras insertados internamente, detallando incidencias por categoría y nivel de urgencia, renderizados al vuelo en el navegador.
- Incluye el cómputo total de tickets y qué usuarios fueron los que más incidencias reportaron en el mes.

### 🛡️ Medidas de Seguridad Backend (Production-Ready)
El servidor en `Node.js / Express` fue refactorizado aplicando buenas prácticas:
- **Variables de Entorno (`.env`):** Ocultación del puerto, la semilla de JWT y las credenciales por defecto.
- **Helmet:** Ocultación y configuración segura de cabeceras HTTP defensivas.
- **Rate-Limiting:** Limitador de peticiones en las rutas de inicio de sesión para mitigar ataques de fuerza bruta (Bots/Diccionario).
- **Manejador Global de Errores:** Evita cierres abruptos del servidor ante excepciones no controladas.

---

## 📸 Galerías de la Interfaz

### 1. Panel Principal del Usuario (Mis Tickets)
Muestra una interfaz limpia donde el usuario puede dar seguimiento a los problemas que ha reportado, viendo su estado de un vistazo.
> ![Mis Tickets](images/user_tickets.png)

### 2. Creación de un Nuevo Ticket
Modal rápido, enfocado en recoger los datos clave sin abrumar al usuario final.
> ![Nuevo Ticket](images/nuevo_ticket.png)

### 3. Panel Global (Vista Administrador)
El administrador puede visualizar y actuar sobre los recursos de toda la empresa, priorizando las insignias rojas de "Urgente".
> ![Vista Administrador](images/admin_tickets.png)

### 4. Historial de Tickets Completados
Sección designada a revisar el trabajo ya resuelto, manteniendo el panel principal libre de ruido.
> ![Tickets Completados](images/completados.png)

### 5. Modal de Exportación Mensual
Herramienta gerencial para agrupar las incidencias mensuales y generar el Excel con métricas.
> ![Exportación](images/exportacion.png)

### 6. Excel Autogenerado
Muestra el resultado del informe mensual, incluyendo resúmenes, estadísticas por usuario y gráficos de barras integrados.
> ![Excel Generado](images/excel_generado.png)
> ![Excel Generado](images/excel_generado2.png)
---

## 🚀 Cómo probar en Local

1. Clona el repositorio:
   ```bash
   git clone https://github.com/BrandonMieres/Gestion-de-incidencias-IT2.git
   ```
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. Configura el Entorno:
   Copia el archivo `.env.example` y renómbralo a `.env`.
   ```bash
   cp .env.example .env
   ```
4. Ejecuta el Servidor:
   ```bash
   node server.js
   ```
5. Abre en tu navegador: `http://localhost:3000`

---
*⌨️ Proyecto creado con ♥ para fines de aprendizaje y portafolio.*
