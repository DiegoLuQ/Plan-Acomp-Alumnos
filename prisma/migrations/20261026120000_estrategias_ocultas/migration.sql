-- CreateTable
CREATE TABLE `EstrategiaOculta` (
    `colegioId` VARCHAR(191) NOT NULL,
    `estrategiaBaseId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EstrategiaOculta_estrategiaBaseId_idx`(`estrategiaBaseId`),
    PRIMARY KEY (`colegioId`, `estrategiaBaseId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `EstrategiaOculta` ADD CONSTRAINT `EstrategiaOculta_colegioId_fkey` FOREIGN KEY (`colegioId`) REFERENCES `Colegio`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EstrategiaOculta` ADD CONSTRAINT `EstrategiaOculta_estrategiaBaseId_fkey` FOREIGN KEY (`estrategiaBaseId`) REFERENCES `EstrategiaBase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

