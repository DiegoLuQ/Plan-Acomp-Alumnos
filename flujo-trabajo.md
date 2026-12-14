# Flujo de Trabajo — Pauta de Acompañamiento Pedagógico (Decreto 67/2018)

Este documento describe el ciclo completo de una pauta de acompañamiento en la plataforma: actores involucrados, acciones en el sistema, documentos físicos/digitales y transiciones de estado.

---

## Diagrama general

```mermaid
flowchart TD
    A["1. Crear pauta<br/>(Docente / Especialista)"] -->|Guarda borrador| B(["BORRADOR"])
    B -->|Edita o registra avance inicial| C(["EN_PROCESO"])
    B -->|Completa Carta de Compromiso| D(["ELABORADA"])
    C -->|Completa Carta de Compromiso| D

    D -->|Imprimir Pauta y Carta Anexo 7| E["2. Firma física<br/>(Familia, Docente y Directivo)"]
    E -->|Envío a UTP / Dirección| F["3. Asistente UTP sube PDFs firmados<br/>(Pauta firmada + Carta firmada)"]
    F -->|Pasa a En proceso y protege contenido| C
    C -->|4. Seguimiento en bitácora durante el año<br/>(Docente / Especialista / Asistente UTP)| G["5. Cierra todas las estrategias +<br/>sube 3er PDF Cierre del Plan"]
    G --> H(["FINALIZADA"])
    H -->|Opcional: archivo manual| I(["ARCHIVADA"])
```

---

## Paso a paso del proceso

### Paso 1: Creación de la pauta
- **Quién:** Docente o Especialista (y Administración si corresponde).
- **Qué hace en la plataforma:**
  1. Abre una nueva pauta (`/pautas/crear`).
  2. Busca al estudiante por **RUT o nombre** (debe tener matrícula vigente en el año escolar activo).
  3. Revisa los datos académicos precargados (promedio, asistencia, etc.) y define el **Objetivo general del acompañamiento** (precargado con el texto institucional por defecto).
  4. Opcionalmente agrega uno o más **co-creadores** (docentes o especialistas que también podrán ver, editar y registrar seguimiento en la pauta).
  5. Selecciona las **dimensiones y estrategias** (del catálogo o personalizadas), asignando responsables, temporalidad y observaciones.
- **Estado resultante:** `BORRADOR` (si además se vuelve a guardar editada o se registra un avance temprano en bitácora, pasa a `EN_PROCESO`).

### Paso 2: Elaboración de la Carta de Compromiso (Anexo 7)
- **Quién:** Docente, Especialista o co-creador.
- **Qué hace en la plataforma:**
  1. Continúa hacia la **Carta de Compromiso** (`/pautas/[id]/compromiso`).
  2. Marca los compromisos del establecimiento y de la familia/estudiante, agrega otros acuerdos si es necesario y define las **fechas de inicio y término**.
  3. Guarda la carta.
- **Estado resultante:** **`ELABORADA`** *(lista para imprimir y firmar).*

### Paso 3: Impresión y firma física
- **Quién:** Docente / Especialista → Familia → Directivo / UTP.
- **Qué ocurre:**
  1. Desde la plataforma se imprimen la **Pauta de Acompañamiento** y la **Carta de Compromiso (Anexo 7)**.
  2. Se recaban las firmas físicas (apoderado, profesor jefe/especialista y representante del establecimiento).
  3. Las copias firmadas se entregan o envían a **Dirección / UTP** para su resguardo y validación.

### Paso 4: Carga de documentos firmados en la plataforma
- **Quién:** **Asistente UTP** (`ASISTENTE_UTP`) *(o el creador/administrador mientras esté habilitado)*.
- **Qué hace en la plataforma:**
  1. Ingresa al listado de pautas (`/pautas`), donde el rol `ASISTENTE_UTP` puede ver **todas las pautas del establecimiento**.
  2. Abre el detalle de la pauta correspondiente y sube en la sección de documentos:
     - **Casillero 1:** `Pauta firmada` (PDF, máx. 3 MB).
     - **Casillero 2:** `Carta de compromiso firmada` (PDF, máx. 3 MB).
- **Estado resultante:**
  - Al subir ambos documentos (`Pauta firmada` + `Carta firmada`), la pauta pasa automáticamente de `ELABORADA` a **`EN_PROCESO`** (acompañamiento firmado y en ejecución).
  - **Protección de contenido:** Una vez subida cualquiera de las firmas iniciales, el contenido de la pauta y la carta de compromiso quedan bloqueados para edición por parte de docentes/especialistas (solo Administración puede editarlos), manteniendo habilitada la bitácora de seguimiento.
  - Si se elimina alguno de estos documentos y deja de tener las dos firmas iniciales, la pauta vuelve a `ELABORADA`.
  - Además, el **Asistente UTP** o **Administrador** cuenta con un selector de estado en el detalle de la pauta para realizar ajustes manuales si se requiere.

### Paso 5: Seguimiento y cierre de estrategias
- **Quién:** Docente, Especialista, Co-creadores y **Asistente UTP**.
- **Qué hace en la plataforma:**
  1. Durante el año escolar se registran avances en la **Bitácora de seguimiento** (`/pautas/[id]/seguimiento`).
  2. Cada estrategia se evalúa con un estado:
     - Abiertas: `Pendiente`, `En proceso`
     - Cerradas: `Cumplida`, `No cumplida`, `Descartada`
  3. El progreso de la pauta se calcula combinando las **estrategias cerradas** + los **3 documentos firmados**.

### Paso 6: Cierre del plan y finalización
- **Quién:** **Asistente UTP** (o creador/administrador).
- **Qué hace en la plataforma:**
  1. Una vez que **todas las estrategias están cerradas** (`Cumplida`, `No cumplida` o `Descartada`), se habilita el **Casillero 3:** `Cierre del plan` (PDF).
  2. Al subir este tercer PDF (teniendo ya los otros dos), la pauta cambia automáticamente a **`FINALIZADA`** y registra su fecha de finalización.
  3. *(Nota: El `ASISTENTE_UTP` o `ADMIN` también puede cambiar el estado manualmente desde el selector en el detalle de la pauta).*

### Paso 7: Promoción de año y continuidad
- **Quién:** Administración / Sistema (`/admin/promocion`).
- **Qué ocurre:**
  - Al aplicar la promoción de año (`2026 → 2027`), se generan las nuevas matrículas y el año siguiente pasa a ser el año activo.
  - **Las pautas NO se archivan automáticamente** ni se cierra el período anterior: las pautas elaboradas a fin de año permanecen **abiertas** y visibles en el historial y seguimiento para ser ejecutadas durante el año siguiente.
  - Una pauta solo pasa a **`ARCHIVADA`** si el **Asistente UTP** o **Administrador** la archiva manualmente (o si se cierra manualmente un año escolar).

---

## Resumen de roles en el flujo

| Rol | Crea/Edita Pauta y Carta | Ve todas las pautas | Sube/Elimina PDFs firmados | Registra en Bitácora | Cambia estado de Pauta |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Docente / Especialista** | Sí (hasta que se suban firmas) | No | Sí (si participa y no está finalizada) | Sí (propias / co-creadas) | No |
| **Asistente UTP** | No (solo lectura de contenido) | **Sí** (del colegio) | **Sí** (cualquier pauta activa) | **Sí** (cualquier pauta activa) | **Sí** |
| **Directivo** | No (solo lectura) | **Sí** (solo lectura) | No | No (solo lectura en `/seguimiento`) | No |
| **Administrador** | Sí | No* (solo en `/seguimiento`) | Sí | Sí | **Sí** |

---

## Cuentas de prueba (instancia local)

> ⚠️ Solo para la instancia local (`http://localhost:3000`). No replicar en producción.

### Colegio Macaya (7)

| Rol | Nombre | Correo | Contraseña | RUT |
| :--- | :--- | :--- | :--- | :--- |
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin Macaya | `admin.macaya@colegiomacaya.cl` | `Colegio123` | 21.111.111-9 |
| Directivo | Directivo Macaya | `directivo.macaya@colegiomacaya.cl` | `Colegio123` | 24.444.444-K |
| **Directivo (Multi-colegio)** | **Directivo Multi-Colegio** | `directivo.multi@colegiomacaya.cl` | `Colegio123` | 36.666.666-4 |
| **Asistente UTP** | **Asistente UTP Macaya** | `utp.macaya@colegiomacaya.cl` | `Colegio123` | 29.111.111-4 |
| Especialista | Especialista Macaya | `especialista.macaya@colegiomacaya.cl` | `Colegio123` | 22.222.222-2 |
| Docente | Docente Macaya | `docente.macaya@colegiomacaya.cl` | `Colegio123` | 23.333.333-6 |

### Colegio Diego Portales (7)

| Rol | Nombre | Correo | Contraseña | RUT |
| :--- | :--- | :--- | :--- | :--- |
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin Diego Portales | `admin.portales@colegiodiegoportales.cl` | `Colegio123` | 31.111.111-6 |
| Directivo | Directivo Diego Portales | `directivo.portales@colegiodiegoportales.cl` | `Colegio123` | 32.222.222-K |
| **Directivo (Multi-colegio)** | **Directivo Multi-Colegio** | `directivo.multi@colegiomacaya.cl` | `Colegio123` | 36.666.666-4 |
| **Asistente UTP** | **Asistente UTP Diego Portales** | `utp.portales@colegiodiegoportales.cl` | `Colegio123` | 33.333.333-3 |
| Especialista | Especialista Diego Portales | `especialista.portales@colegiodiegoportales.cl` | `Colegio123` | 34.444.444-7 |
| Docente | Docente Diego Portales | `docente.portales@colegiodiegoportales.cl` | `Colegio123` | 35.555.555-0 |

### Colegio San Andrés (6)

| Rol | Nombre | Correo | Contraseña | RUT |
| :--- | :--- | :--- | :--- | :--- |
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin San Andrés | `admin.sanandres@colegiosanandres.cl` | `Colegio123` | 41.111.111-3 |
| Directivo | Directivo San Andrés | `directivo.sanandres@colegiosanandres.cl` | `Colegio123` | 42.222.222-7 |
| **Asistente UTP** | **Asistente UTP San Andrés** | `utp.sanandres@colegiosanandres.cl` | `Colegio123` | 43.333.333-0 |
| Especialista | Especialista San Andrés | `especialista.sanandres@colegiosanandres.cl` | `Colegio123` | 44.444.444-4 |
| Docente | Docente San Andrés | `docente.sanandres@colegiosanandres.cl` | `Colegio123` | 45.555.555-8 |
