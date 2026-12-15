-- AlterTable: guardar ruta en disco en lugar del binario en la base de datos
ALTER TABLE `DocumentoPauta` ADD COLUMN `ruta` VARCHAR(191) NOT NULL DEFAULT '';
UPDATE `DocumentoPauta` SET `ruta` = CONCAT('documentos/', `id`, '.pdf') WHERE `ruta` = '';
ALTER TABLE `DocumentoPauta` MODIFY COLUMN `ruta` VARCHAR(191) NOT NULL;
ALTER TABLE `DocumentoPauta` DROP COLUMN `contenido`;
