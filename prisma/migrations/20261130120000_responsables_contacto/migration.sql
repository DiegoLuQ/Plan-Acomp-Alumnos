-- AlterTable
ALTER TABLE `ResponsableCatalogo` ADD COLUMN `esProfesorJefe` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `ResponsableContacto` (
    `colegioId` VARCHAR(191) NOT NULL,
    `responsableId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ResponsableContacto_responsableId_idx`(`responsableId`),
    PRIMARY KEY (`colegioId`, `responsableId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ResponsableContacto` ADD CONSTRAINT `ResponsableContacto_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponsableContacto` ADD CONSTRAINT `ResponsableContacto_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `ResponsableCatalogo`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- El responsable oficial "Profesor Jefe" toma el correo del profesor jefe del
-- curso del estudiante; también las versiones propias que algún colegio haya
-- creado al renombrarlo.
UPDATE `ResponsableCatalogo` SET `esProfesorJefe` = true WHERE `nombre` = 'Profesor Jefe';
