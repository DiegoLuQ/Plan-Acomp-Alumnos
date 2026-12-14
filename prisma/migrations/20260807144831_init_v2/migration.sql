-- CreateTable
CREATE TABLE `Colegio` (
    `id` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `rbd` VARCHAR(191) NOT NULL,
    `logoUrl` VARCHAR(191) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `consultaPublicaActiva` BOOLEAN NOT NULL DEFAULT true,
    `consultaRequierePin` BOOLEAN NOT NULL DEFAULT true,
    `consultaVigenciaDias` INTEGER NOT NULL DEFAULT 180,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Colegio_rbd_key`(`rbd`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PeriodoEscolar` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `anio` INTEGER NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT false,
    `cerrado` BOOLEAN NOT NULL DEFAULT false,
    `fechaInicio` DATETIME(3) NULL,
    `fechaTermino` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PeriodoEscolar_colegioId_activo_idx`(`colegioId`, `activo`),
    UNIQUE INDEX `PeriodoEscolar_colegioId_anio_key`(`colegioId`, `anio`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Usuario` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `rut` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `rol` ENUM('ADMIN', 'ESPECIALISTA', 'DOCENTE', 'DIRECTIVO', 'APODERADO') NOT NULL DEFAULT 'DOCENTE',
    `estado` ENUM('ACTIVO', 'INACTIVO', 'SUSPENDIDO', 'BLOQUEADO') NOT NULL DEFAULT 'ACTIVO',
    `ultimoAcceso` DATETIME(3) NULL,
    `intentosFallidos` INTEGER NOT NULL DEFAULT 0,
    `bloqueadoHasta` DATETIME(3) NULL,
    `debeCambiarPassword` BOOLEAN NOT NULL DEFAULT true,
    `resetTokenHash` VARCHAR(191) NULL,
    `resetTokenExpires` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Usuario_colegioId_rol_estado_idx`(`colegioId`, `rol`, `estado`),
    INDEX `Usuario_email_idx`(`email`),
    UNIQUE INDEX `Usuario_colegioId_rut_key`(`colegioId`, `rut`),
    UNIQUE INDEX `Usuario_colegioId_email_key`(`colegioId`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Apoderado` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `rut` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `telefono` VARCHAR(191) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `usuarioId` VARCHAR(191) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Apoderado_usuarioId_key`(`usuarioId`),
    INDEX `Apoderado_colegioId_email_idx`(`colegioId`, `email`),
    UNIQUE INDEX `Apoderado_colegioId_rut_key`(`colegioId`, `rut`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApoderadoEstudiante` (
    `apoderadoId` VARCHAR(191) NOT NULL,
    `estudianteId` VARCHAR(191) NOT NULL,
    `parentesco` VARCHAR(191) NULL,
    `esTitular` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ApoderadoEstudiante_estudianteId_idx`(`estudianteId`),
    PRIMARY KEY (`apoderadoId`, `estudianteId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Estudiante` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `rut` VARCHAR(191) NOT NULL,
    `nombres` VARCHAR(191) NOT NULL,
    `apellidos` VARCHAR(191) NOT NULL,
    `fechaNacimiento` DATETIME(3) NULL,
    `estado` ENUM('ACTIVO', 'RETIRADO', 'TRASLADADO', 'EGRESADO', 'SUSPENDIDO') NOT NULL DEFAULT 'ACTIVO',
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Estudiante_colegioId_estado_idx`(`colegioId`, `estado`),
    INDEX `Estudiante_colegioId_apellidos_idx`(`colegioId`, `apellidos`),
    UNIQUE INDEX `Estudiante_colegioId_rut_key`(`colegioId`, `rut`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Curso` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `periodoId` VARCHAR(191) NOT NULL,
    `nivel` ENUM('PK', 'K', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'M1', 'M2', 'M3', 'M4', 'EGRESO') NOT NULL,
    `letra` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `profesorJefeId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Curso_colegioId_periodoId_idx`(`colegioId`, `periodoId`),
    INDEX `Curso_profesorJefeId_idx`(`profesorJefeId`),
    UNIQUE INDEX `Curso_colegioId_periodoId_nivel_letra_key`(`colegioId`, `periodoId`, `nivel`, `letra`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Matricula` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `estudianteId` VARCHAR(191) NOT NULL,
    `periodoId` VARCHAR(191) NOT NULL,
    `cursoId` VARCHAR(191) NOT NULL,
    `cursoTexto` VARCHAR(191) NOT NULL,
    `numeroLista` INTEGER NULL,
    `estado` ENUM('VIGENTE', 'RETIRADA', 'TRASLADADA', 'CERRADA') NOT NULL DEFAULT 'VIGENTE',
    `resultado` ENUM('PENDIENTE', 'PROMOVIDO', 'PROMOVIDO_CON_CONDICIONES', 'REPITE', 'RETIRADO', 'EGRESADO') NOT NULL DEFAULT 'PENDIENTE',
    `promedioFinal` DOUBLE NULL,
    `porcentajeAsistencia` DOUBLE NULL,
    `asignaturasReprobadas` INTEGER NOT NULL DEFAULT 0,
    `fechaIngreso` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `fechaRetiro` DATETIME(3) NULL,
    `motivoRetiro` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Matricula_colegioId_periodoId_estado_idx`(`colegioId`, `periodoId`, `estado`),
    INDEX `Matricula_cursoId_idx`(`cursoId`),
    UNIQUE INDEX `Matricula_estudianteId_periodoId_key`(`estudianteId`, `periodoId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PautaAcompanamiento` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `periodoId` VARCHAR(191) NOT NULL,
    `estudianteId` VARCHAR(191) NOT NULL,
    `matriculaId` VARCHAR(191) NULL,
    `cursoTexto` VARCHAR(191) NOT NULL,
    `creadorId` VARCHAR(191) NOT NULL,
    `estado` ENUM('BORRADOR', 'EN_PROCESO', 'FINALIZADA', 'ARCHIVADA') NOT NULL DEFAULT 'BORRADOR',
    `version` INTEGER NOT NULL DEFAULT 1,
    `objetivoGeneral` TEXT NOT NULL,
    `promedioFinal` DOUBLE NULL,
    `porcentajeAsistencia` DOUBLE NULL,
    `asignaturasReprobadas` INTEGER NOT NULL DEFAULT 0,
    `riesgoRepitencia` BOOLEAN NOT NULL DEFAULT false,
    `promovidoSinCondiciones` BOOLEAN NOT NULL DEFAULT false,
    `visibleApoderado` BOOLEAN NOT NULL DEFAULT false,
    `fechaFinalizacion` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PautaAcompanamiento_colegioId_periodoId_estado_idx`(`colegioId`, `periodoId`, `estado`),
    INDEX `PautaAcompanamiento_estudianteId_periodoId_idx`(`estudianteId`, `periodoId`),
    INDEX `PautaAcompanamiento_creadorId_idx`(`creadorId`),
    INDEX `PautaAcompanamiento_colegioId_deletedAt_idx`(`colegioId`, `deletedAt`),
    INDEX `PautaAcompanamiento_matriculaId_idx`(`matriculaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PautaCoCreador` (
    `pautaId` VARCHAR(191) NOT NULL,
    `usuarioId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PautaCoCreador_usuarioId_idx`(`usuarioId`),
    PRIMARY KEY (`pautaId`, `usuarioId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Dimension` (
    `id` VARCHAR(191) NOT NULL,
    `codigo` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `color` VARCHAR(191) NOT NULL DEFAULT 'blue',
    `orden` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `Dimension_codigo_key`(`codigo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EstrategiaBase` (
    `id` VARCHAR(191) NOT NULL,
    `dimensionId` VARCHAR(191) NOT NULL,
    `titulo` VARCHAR(191) NOT NULL,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `colegioId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EstrategiaBase_dimensionId_activo_idx`(`dimensionId`, `activo`),
    INDEX `EstrategiaBase_colegioId_idx`(`colegioId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EstrategiaPauta` (
    `id` VARCHAR(191) NOT NULL,
    `pautaId` VARCHAR(191) NOT NULL,
    `dimensionId` VARCHAR(191) NOT NULL,
    `estrategiaBaseId` VARCHAR(191) NULL,
    `titulo` VARCHAR(191) NOT NULL,
    `esPersonalizada` BOOLEAN NOT NULL DEFAULT false,
    `responsablesOtros` VARCHAR(191) NULL,
    `temporalidad` ENUM('SEMANAL', 'QUINCENAL', 'MENSUAL', 'BIMENSUAL', 'CADA_45_DIAS', 'SEMESTRAL', 'OTRO') NOT NULL DEFAULT 'MENSUAL',
    `temporalidadDetalle` VARCHAR(191) NULL,
    `observacion` TEXT NULL,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EstrategiaPauta_pautaId_idx`(`pautaId`),
    INDEX `EstrategiaPauta_estrategiaBaseId_idx`(`estrategiaBaseId`),
    INDEX `EstrategiaPauta_dimensionId_idx`(`dimensionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ResponsableCatalogo` (
    `id` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `colegioId` VARCHAR(191) NULL,

    INDEX `ResponsableCatalogo_colegioId_activo_idx`(`colegioId`, `activo`),
    UNIQUE INDEX `ResponsableCatalogo_colegioId_nombre_key`(`colegioId`, `nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EstrategiaResponsable` (
    `estrategiaPautaId` VARCHAR(191) NOT NULL,
    `responsableId` VARCHAR(191) NOT NULL,

    INDEX `EstrategiaResponsable_responsableId_idx`(`responsableId`),
    PRIMARY KEY (`estrategiaPautaId`, `responsableId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SeguimientoEstrategia` (
    `id` VARCHAR(191) NOT NULL,
    `estrategiaPautaId` VARCHAR(191) NOT NULL,
    `evaluadorId` VARCHAR(191) NOT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `estado` ENUM('PENDIENTE', 'EN_PROCESO', 'CUMPLIDA', 'NO_CUMPLIDA', 'DESCARTADA') NOT NULL DEFAULT 'PENDIENTE',
    `observacion` TEXT NOT NULL,
    `visibleApoderado` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SeguimientoEstrategia_estrategiaPautaId_fecha_idx`(`estrategiaPautaId`, `fecha`),
    INDEX `SeguimientoEstrategia_evaluadorId_idx`(`evaluadorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AccesoConsulta` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `estudianteId` VARCHAR(191) NOT NULL,
    `pinHash` VARCHAR(191) NOT NULL,
    `generadoPorId` VARCHAR(191) NULL,
    `enviadoA` VARCHAR(191) NULL,
    `enviadoEn` DATETIME(3) NULL,
    `expiraEn` DATETIME(3) NOT NULL,
    `revocado` BOOLEAN NOT NULL DEFAULT false,
    `usosTotales` INTEGER NOT NULL DEFAULT 0,
    `ultimoUso` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AccesoConsulta_colegioId_estudianteId_revocado_idx`(`colegioId`, `estudianteId`, `revocado`),
    INDEX `AccesoConsulta_expiraEn_idx`(`expiraEn`),
    INDEX `AccesoConsulta_generadoPorId_idx`(`generadoPorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IntentoConsulta` (
    `id` VARCHAR(191) NOT NULL,
    `rutConsultado` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(191) NOT NULL,
    `userAgent` TEXT NULL,
    `exito` BOOLEAN NOT NULL,
    `motivoFallo` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `IntentoConsulta_rutConsultado_createdAt_idx`(`rutConsultado`, `createdAt`),
    INDEX `IntentoConsulta_ip_createdAt_idx`(`ip`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProgresionNivel` (
    `nivelOrigen` ENUM('PK', 'K', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'M1', 'M2', 'M3', 'M4', 'EGRESO') NOT NULL,
    `nivelDestino` ENUM('PK', 'K', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'M1', 'M2', 'M3', 'M4', 'EGRESO') NOT NULL,

    PRIMARY KEY (`nivelOrigen`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProcesoPromocion` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `periodoOrigenId` VARCHAR(191) NOT NULL,
    `periodoDestinoId` VARCHAR(191) NOT NULL,
    `estado` ENUM('BORRADOR', 'EN_REVISION', 'APLICADO', 'ANULADO') NOT NULL DEFAULT 'BORRADOR',
    `ejecutadoPorId` VARCHAR(191) NOT NULL,
    `generadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `aplicadoEn` DATETIME(3) NULL,
    `totalEstudiantes` INTEGER NOT NULL DEFAULT 0,
    `totalPromovidos` INTEGER NOT NULL DEFAULT 0,
    `totalRepitentes` INTEGER NOT NULL DEFAULT 0,
    `totalEgresados` INTEGER NOT NULL DEFAULT 0,

    INDEX `ProcesoPromocion_colegioId_estado_idx`(`colegioId`, `estado`),
    INDEX `ProcesoPromocion_periodoOrigenId_idx`(`periodoOrigenId`),
    INDEX `ProcesoPromocion_periodoDestinoId_idx`(`periodoDestinoId`),
    INDEX `ProcesoPromocion_ejecutadoPorId_idx`(`ejecutadoPorId`),
    UNIQUE INDEX `ProcesoPromocion_colegioId_periodoOrigenId_periodoDestinoId_key`(`colegioId`, `periodoOrigenId`, `periodoDestinoId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProcesoPromocionDetalle` (
    `id` VARCHAR(191) NOT NULL,
    `procesoId` VARCHAR(191) NOT NULL,
    `estudianteId` VARCHAR(191) NOT NULL,
    `matriculaOrigenId` VARCHAR(191) NOT NULL,
    `cursoOrigenTexto` VARCHAR(191) NOT NULL,
    `nivelDestinoSugerido` ENUM('PK', 'K', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'M1', 'M2', 'M3', 'M4', 'EGRESO') NULL,
    `cursoDestinoId` VARCHAR(191) NULL,
    `resultado` ENUM('PENDIENTE', 'PROMOVIDO', 'PROMOVIDO_CON_CONDICIONES', 'REPITE', 'RETIRADO', 'EGRESADO') NOT NULL DEFAULT 'PENDIENTE',
    `motivoSugerencia` TEXT NULL,
    `requiereRevision` BOOLEAN NOT NULL DEFAULT false,
    `aplicado` BOOLEAN NOT NULL DEFAULT false,
    `observacion` TEXT NULL,

    INDEX `ProcesoPromocionDetalle_procesoId_resultado_idx`(`procesoId`, `resultado`),
    INDEX `ProcesoPromocionDetalle_procesoId_requiereRevision_idx`(`procesoId`, `requiereRevision`),
    INDEX `ProcesoPromocionDetalle_estudianteId_idx`(`estudianteId`),
    INDEX `ProcesoPromocionDetalle_matriculaOrigenId_idx`(`matriculaOrigenId`),
    INDEX `ProcesoPromocionDetalle_cursoDestinoId_idx`(`cursoDestinoId`),
    UNIQUE INDEX `ProcesoPromocionDetalle_procesoId_estudianteId_key`(`procesoId`, `estudianteId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LogAuditoria` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `usuarioId` VARCHAR(191) NULL,
    `actorTipo` VARCHAR(191) NOT NULL DEFAULT 'USUARIO',
    `accion` VARCHAR(191) NOT NULL,
    `entidad` VARCHAR(191) NOT NULL,
    `entidadId` VARCHAR(191) NOT NULL,
    `detalles` JSON NULL,
    `ip` VARCHAR(191) NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LogAuditoria_colegioId_createdAt_idx`(`colegioId`, `createdAt`),
    INDEX `LogAuditoria_entidad_entidadId_idx`(`entidad`, `entidadId`),
    INDEX `LogAuditoria_usuarioId_createdAt_idx`(`usuarioId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PeriodoEscolar` ADD CONSTRAINT `PeriodoEscolar_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Usuario` ADD CONSTRAINT `Usuario_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Apoderado` ADD CONSTRAINT `Apoderado_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Apoderado` ADD CONSTRAINT `Apoderado_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApoderadoEstudiante` ADD CONSTRAINT `ApoderadoEstudiante_apoderadoId_fkey` FOREIGN KEY (`apoderadoId`) REFERENCES `Apoderado`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApoderadoEstudiante` ADD CONSTRAINT `ApoderadoEstudiante_estudianteId_fkey` FOREIGN KEY (`estudianteId`) REFERENCES `Estudiante`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Estudiante` ADD CONSTRAINT `Estudiante_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Curso` ADD CONSTRAINT `Curso_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Curso` ADD CONSTRAINT `Curso_periodoId_fkey` FOREIGN KEY (`periodoId`) REFERENCES `PeriodoEscolar`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Curso` ADD CONSTRAINT `Curso_profesorJefeId_fkey` FOREIGN KEY (`profesorJefeId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Matricula` ADD CONSTRAINT `Matricula_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Matricula` ADD CONSTRAINT `Matricula_estudianteId_fkey` FOREIGN KEY (`estudianteId`) REFERENCES `Estudiante`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Matricula` ADD CONSTRAINT `Matricula_periodoId_fkey` FOREIGN KEY (`periodoId`) REFERENCES `PeriodoEscolar`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Matricula` ADD CONSTRAINT `Matricula_cursoId_fkey` FOREIGN KEY (`cursoId`) REFERENCES `Curso`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaAcompanamiento` ADD CONSTRAINT `PautaAcompanamiento_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaAcompanamiento` ADD CONSTRAINT `PautaAcompanamiento_periodoId_fkey` FOREIGN KEY (`periodoId`) REFERENCES `PeriodoEscolar`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaAcompanamiento` ADD CONSTRAINT `PautaAcompanamiento_estudianteId_fkey` FOREIGN KEY (`estudianteId`) REFERENCES `Estudiante`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaAcompanamiento` ADD CONSTRAINT `PautaAcompanamiento_matriculaId_fkey` FOREIGN KEY (`matriculaId`) REFERENCES `Matricula`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaAcompanamiento` ADD CONSTRAINT `PautaAcompanamiento_creadorId_fkey` FOREIGN KEY (`creadorId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaCoCreador` ADD CONSTRAINT `PautaCoCreador_pautaId_fkey` FOREIGN KEY (`pautaId`) REFERENCES `PautaAcompanamiento`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PautaCoCreador` ADD CONSTRAINT `PautaCoCreador_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `Usuario`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaBase` ADD CONSTRAINT `EstrategiaBase_dimensionId_fkey` FOREIGN KEY (`dimensionId`) REFERENCES `Dimension`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaBase` ADD CONSTRAINT `EstrategiaBase_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaPauta` ADD CONSTRAINT `EstrategiaPauta_pautaId_fkey` FOREIGN KEY (`pautaId`) REFERENCES `PautaAcompanamiento`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaPauta` ADD CONSTRAINT `EstrategiaPauta_dimensionId_fkey` FOREIGN KEY (`dimensionId`) REFERENCES `Dimension`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaPauta` ADD CONSTRAINT `EstrategiaPauta_estrategiaBaseId_fkey` FOREIGN KEY (`estrategiaBaseId`) REFERENCES `EstrategiaBase`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponsableCatalogo` ADD CONSTRAINT `ResponsableCatalogo_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaResponsable` ADD CONSTRAINT `EstrategiaResponsable_estrategiaPautaId_fkey` FOREIGN KEY (`estrategiaPautaId`) REFERENCES `EstrategiaPauta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaResponsable` ADD CONSTRAINT `EstrategiaResponsable_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `ResponsableCatalogo`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SeguimientoEstrategia` ADD CONSTRAINT `SeguimientoEstrategia_estrategiaPautaId_fkey` FOREIGN KEY (`estrategiaPautaId`) REFERENCES `EstrategiaPauta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SeguimientoEstrategia` ADD CONSTRAINT `SeguimientoEstrategia_evaluadorId_fkey` FOREIGN KEY (`evaluadorId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AccesoConsulta` ADD CONSTRAINT `AccesoConsulta_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AccesoConsulta` ADD CONSTRAINT `AccesoConsulta_estudianteId_fkey` FOREIGN KEY (`estudianteId`) REFERENCES `Estudiante`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AccesoConsulta` ADD CONSTRAINT `AccesoConsulta_generadoPorId_fkey` FOREIGN KEY (`generadoPorId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocion` ADD CONSTRAINT `ProcesoPromocion_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocion` ADD CONSTRAINT `ProcesoPromocion_periodoOrigenId_fkey` FOREIGN KEY (`periodoOrigenId`) REFERENCES `PeriodoEscolar`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocion` ADD CONSTRAINT `ProcesoPromocion_periodoDestinoId_fkey` FOREIGN KEY (`periodoDestinoId`) REFERENCES `PeriodoEscolar`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocion` ADD CONSTRAINT `ProcesoPromocion_ejecutadoPorId_fkey` FOREIGN KEY (`ejecutadoPorId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocionDetalle` ADD CONSTRAINT `ProcesoPromocionDetalle_procesoId_fkey` FOREIGN KEY (`procesoId`) REFERENCES `ProcesoPromocion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocionDetalle` ADD CONSTRAINT `ProcesoPromocionDetalle_estudianteId_fkey` FOREIGN KEY (`estudianteId`) REFERENCES `Estudiante`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocionDetalle` ADD CONSTRAINT `ProcesoPromocionDetalle_matriculaOrigenId_fkey` FOREIGN KEY (`matriculaOrigenId`) REFERENCES `Matricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcesoPromocionDetalle` ADD CONSTRAINT `ProcesoPromocionDetalle_cursoDestinoId_fkey` FOREIGN KEY (`cursoDestinoId`) REFERENCES `Curso`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
