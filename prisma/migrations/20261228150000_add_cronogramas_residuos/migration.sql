-- CreateTable
CREATE TABLE "CronogramaResiduos" (
    "id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "aviso" TEXT,
    "desde" TIMESTAMP(3),
    "hasta" TIMESTAMP(3),
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "autorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CronogramaResiduos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CronogramaResiduosDia" (
    "id" TEXT NOT NULL,
    "cronogramaId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "barrios" TEXT NOT NULL,
    "feriado" BOOLEAN NOT NULL DEFAULT false,
    "nota" TEXT,
    CONSTRAINT "CronogramaResiduosDia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CronogramaResiduosDoc" (
    "id" TEXT NOT NULL,
    "cronogramaId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT,
    "bytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CronogramaResiduosDoc_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CronogramaResiduos_publicado_hasta_idx" ON "CronogramaResiduos"("publicado", "hasta");
CREATE INDEX "CronogramaResiduosDia_cronogramaId_fecha_idx" ON "CronogramaResiduosDia"("cronogramaId", "fecha");
CREATE INDEX "CronogramaResiduosDoc_cronogramaId_idx" ON "CronogramaResiduosDoc"("cronogramaId");

-- AddForeignKey
ALTER TABLE "CronogramaResiduosDia" ADD CONSTRAINT "CronogramaResiduosDia_cronogramaId_fkey" FOREIGN KEY ("cronogramaId") REFERENCES "CronogramaResiduos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CronogramaResiduosDoc" ADD CONSTRAINT "CronogramaResiduosDoc_cronogramaId_fkey" FOREIGN KEY ("cronogramaId") REFERENCES "CronogramaResiduos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
