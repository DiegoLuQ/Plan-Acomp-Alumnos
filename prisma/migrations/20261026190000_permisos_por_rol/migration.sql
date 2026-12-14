-- CreateTable
CREATE TABLE `PermisosRol` (
    `colegioId` VARCHAR(191) NOT NULL,
    `rol` ENUM('SUPERADMIN', 'ADMIN', 'ESPECIALISTA', 'DOCENTE', 'DIRECTIVO', 'APODERADO') NOT NULL,
    `permisos` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`colegioId`, `rol`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PermisosRol` ADD CONSTRAINT `PermisosRol_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

