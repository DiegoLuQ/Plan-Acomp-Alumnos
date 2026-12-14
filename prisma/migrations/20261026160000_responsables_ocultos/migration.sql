-- CreateTable
CREATE TABLE `ResponsableOculto` (
    `colegioId` VARCHAR(191) NOT NULL,
    `responsableId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ResponsableOculto_responsableId_idx`(`responsableId`),
    PRIMARY KEY (`colegioId`, `responsableId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ResponsableOculto` ADD CONSTRAINT `ResponsableOculto_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponsableOculto` ADD CONSTRAINT `ResponsableOculto_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `ResponsableCatalogo`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

