-- AlterTable
ALTER TABLE `DocumentoPauta` ADD COLUMN `tipo` ENUM('PAUTA_FIRMADA', 'CARTA_FIRMADA', 'CIERRE_PLAN') NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `DocumentoPauta_pautaId_tipo_key` ON `DocumentoPauta`(`pautaId`, `tipo`);

