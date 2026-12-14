-- AlterTable
ALTER TABLE `PautaAcompanamiento` MODIFY `estado` ENUM('BORRADOR', 'EN_PROCESO', 'ELABORADA', 'FINALIZADA', 'ARCHIVADA') NOT NULL DEFAULT 'BORRADOR';

-- CreateTable
CREATE TABLE `DocumentoPauta` (
    `id` VARCHAR(191) NOT NULL,
    `colegioId` VARCHAR(191) NOT NULL,
    `pautaId` VARCHAR(191) NOT NULL,
    `nombreArchivo` VARCHAR(191) NOT NULL,
    `tamano` INTEGER NOT NULL,
    `contenido` MEDIUMBLOB NOT NULL,
    `subidoPorId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DocumentoPauta_colegioId_pautaId_idx`(`colegioId`, `pautaId`),
    INDEX `DocumentoPauta_pautaId_idx`(`pautaId`),
    INDEX `DocumentoPauta_subidoPorId_idx`(`subidoPorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `DocumentoPauta` ADD CONSTRAINT `DocumentoPauta_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentoPauta` ADD CONSTRAINT `DocumentoPauta_pautaId_fkey` FOREIGN KEY (`pautaId`) REFERENCES `PautaAcompanamiento`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentoPauta` ADD CONSTRAINT `DocumentoPauta_subidoPorId_fkey` FOREIGN KEY (`subidoPorId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

