# Trading Tracker

Aplicación web para la gestión financiera y seguimiento de portafolios de **Prop Firms** (cuentas de evaluación y cuentas fondeadas/Live) en dólares estadounidenses (**USD / $**). Permite controlar costes de challenges, retiros (payouts), curva de capital, ROI y rentabilidad por empresa directamente desde el navegador.

## Funcionalidades principales

- **Dashboard analítico:**
  - KPIs en tiempo real: evaluaciones, cuentas live, Funding Ratio (`Passed` vs `Suspendida`), gastos totales, ganancias, promedio por retiro (`Prom`), beneficio neto y `ROI %`.
  - **Gráfico de evolución de capital (P&L acumulado)** con **Chart.js**, agrupado por día y adaptado automáticamente al modo claro/oscuro.
  - Rankings de **Top Empresas por ROI** y **Top Empresas por Retiros** con barras de progreso proporcionales.
  - Filtros rápidos de rango (`7D`, `30D`, `YTD`, `Todo`) y selector de fechas personalizado.
- **Gestión de Cuentas:**
  - Alta, edición y eliminación de cuentas con soporte para tamaño opcional (`50K`, `100K`, etc.).
  - Búsqueda instantánea y filtros por **Tipo** (`Evaluación` / `Live`) y **Estado** (`Activa` / `Passed` / `Suspendida`).
- **Historial de Movimientos:**
  - Registro cronológico de todos los retiros y gastos con notas opcionales, búsqueda y filtros por tipo.
  - Resumen del balance filtrado, edición y eliminación individual con confirmación modal.
- **Backup y portabilidad:**
  - Exportación e importación de copia de seguridad en **JSON** (compatible con validación de esquema).
  - Exportación de movimientos en **CSV** (compatible con Excel).
- **Experiencia de usuario:**
  - Modo claro/oscuro nativo (`darkMode: 'class'` en Tailwind CSS) sin parpadeos al cargar.
  - Diseño responsive con barra lateral en escritorio y navegación inferior fija en móvil.
  - Persistencia local segura en `localStorage` y notificaciones *toast*.

## Estructura del proyecto

```text
trading-tracker/
├── index.html                  # Estructura semántica, vistas y modales
├── app.js                      # Estado, lógica financiera, Chart.js y backup JSON/CSV
├── styles.css                  # Tokens de superficie, microinteracciones y accesibilidad
├── avatar.jpg                  # Imagen de perfil
├── favicon.ico                 # Icono del sitio
├── icono-removebg-preview.png  # Logotipo
└── README.md
```

## Puesta en marcha

Al ser una aplicación estática sin dependencias de compilación, puede abrirse directamente en el navegador o servirse con cualquier servidor HTTP local:

```bash
git clone https://github.com/Papito084/trading-tracker.git
cd trading-tracker
python -m http.server 8000
```

Luego visita `http://localhost:8000`.
