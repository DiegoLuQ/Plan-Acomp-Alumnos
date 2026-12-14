-- Persona + Usuario como membresía
--
-- `Usuario` deja de ser "la cuenta" y pasa a ser el vínculo entre una persona y
-- un establecimiento. Las credenciales y los datos de identidad suben a
-- `Persona`, que es única en toda la plataforma. `Usuario.id` NO cambia, de modo
-- que todas las claves foráneas existentes (pautas, seguimientos, jefaturas,
-- PIN, promociones) siguen apuntando a la misma fila.
--
-- El traspaso agrupa por correo: si una misma persona ya existía en dos
-- colegios, queda como UNA Persona con dos membresías. En ese caso sobrevive la
-- contraseña de la fila más antigua; la otra deja de usarse.

-- ── 1. Identidad ──────────────────────────────────────────────────────────
CREATE TABLE `Persona` (
    `id` VARCHAR(191) NOT NULL,
    `rut` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `debeCambiarPassword` BOOLEAN NOT NULL DEFAULT true,
    `resetTokenHash` VARCHAR(191) NULL,
    `resetTokenExpires` DATETIME(3) NULL,
    `ultimoAcceso` DATETIME(3) NULL,
    `intentosFallidos` INTEGER NOT NULL DEFAULT 0,
    `bloqueadoHasta` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Persona_rut_key`(`rut`),
    UNIQUE INDEX `Persona_email_key`(`email`),
    INDEX `Persona_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── 2. Una Persona por correo, con los datos de su fila más antigua ───────
-- Se usa ROW_NUMBER en vez de GROUP BY porque MySQL 8 trae ONLY_FULL_GROUP_BY
-- activo y rechazaría seleccionar columnas no agregadas.
--
-- ⚠ `Persona.rut` es único global: si dos correos distintos comparten RUT, este
-- INSERT falla y la migración se detiene. Es deliberado — son datos que hay que
-- corregir a mano antes de migrar, no algo que deba resolverse en silencio.
INSERT INTO `Persona` (
    `id`, `rut`, `nombre`, `email`, `passwordHash`, `debeCambiarPassword`,
    `resetTokenHash`, `resetTokenExpires`, `ultimoAcceso`, `intentosFallidos`,
    `bloqueadoHasta`, `deletedAt`, `createdAt`, `updatedAt`
)
SELECT
    x.`id`, x.`rut`, x.`nombre`, x.`email`, x.`passwordHash`, x.`debeCambiarPassword`,
    x.`resetTokenHash`, x.`resetTokenExpires`, x.`ultimoAcceso`, x.`intentosFallidos`,
    x.`bloqueadoHasta`, x.`deletedAt`, x.`createdAt`, x.`updatedAt`
FROM (
    SELECT
        u.*,
        ROW_NUMBER() OVER (PARTITION BY u.`email` ORDER BY u.`createdAt` ASC, u.`id` ASC) AS rn
    FROM `Usuario` u
) x
WHERE x.rn = 1;

-- ── 3. Enlazar cada membresía con su persona ─────────────────────────────
ALTER TABLE `Usuario` ADD COLUMN `personaId` VARCHAR(191) NULL;

UPDATE `Usuario` u
JOIN `Persona` p ON p.`email` = u.`email`
SET u.`personaId` = p.`id`;

ALTER TABLE `Usuario` MODIFY COLUMN `personaId` VARCHAR(191) NOT NULL;

-- ── 4. Quitar de la membresía lo que ahora vive en Persona ───────────────
DROP INDEX `Usuario_colegioId_rut_key` ON `Usuario`;
DROP INDEX `Usuario_colegioId_email_key` ON `Usuario`;
DROP INDEX `Usuario_email_idx` ON `Usuario`;

ALTER TABLE `Usuario`
    DROP COLUMN `rut`,
    DROP COLUMN `nombre`,
    DROP COLUMN `email`,
    DROP COLUMN `passwordHash`,
    DROP COLUMN `ultimoAcceso`,
    DROP COLUMN `intentosFallidos`,
    DROP COLUMN `bloqueadoHasta`,
    DROP COLUMN `debeCambiarPassword`,
    DROP COLUMN `resetTokenHash`,
    DROP COLUMN `resetTokenExpires`;

-- ── 5. SUPERADMIN: el único rol que opera sobre varios establecimientos ──
ALTER TABLE `Usuario` MODIFY COLUMN `rol`
    ENUM('SUPERADMIN', 'ADMIN', 'ESPECIALISTA', 'DOCENTE', 'DIRECTIVO', 'APODERADO')
    NOT NULL DEFAULT 'DOCENTE';

-- ── 6. Índices y clave foránea de la membresía ───────────────────────────
CREATE UNIQUE INDEX `Usuario_colegioId_personaId_key` ON `Usuario`(`colegioId`, `personaId`);
CREATE INDEX `Usuario_personaId_idx` ON `Usuario`(`personaId`);

ALTER TABLE `Usuario`
    ADD CONSTRAINT `Usuario_personaId_fkey`
    FOREIGN KEY (`personaId`) REFERENCES `Persona`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
