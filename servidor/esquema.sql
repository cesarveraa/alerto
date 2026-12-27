-- Se puede correr las veces que haga falta. Los momentos van en milisegundos, como en la página.
CREATE TABLE IF NOT EXISTS vecinos (
  id        text PRIMARY KEY,
  huella    text NOT NULL UNIQUE,
  creado    bigint NOT NULL,
  bloqueado boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS avisos (
  id       text PRIMARY KEY,
  vecino   text NOT NULL REFERENCES vecinos,
  tipo     text NOT NULL,
  lat      double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng      double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  lugar    text NOT NULL,
  texto    text NOT NULL CHECK (length(texto) <= 200),
  creado   bigint NOT NULL,
  -- La última vez que alguien dijo que sigue. La mantiene el disparador de abajo.
  visto    bigint NOT NULL,
  sigue    integer NOT NULL DEFAULT 0,
  termino  integer NOT NULL DEFAULT 0,
  cerrado  boolean NOT NULL DEFAULT false,
  oculto   boolean NOT NULL DEFAULT false,
  revisado boolean NOT NULL DEFAULT false,
  -- Lo borrado pierde su texto, pero cuenta para el límite por hora.
  borrado  boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS avisos_vivos ON avisos (visto DESC) WHERE NOT borrado;
CREATE INDEX IF NOT EXISTS avisos_de ON avisos (vecino, creado);

CREATE TABLE IF NOT EXISTS votos (
  aviso   text NOT NULL REFERENCES avisos ON DELETE CASCADE,
  vecino  text NOT NULL REFERENCES vecinos,
  voto    text NOT NULL CHECK (voto IN ('sigue', 'termino')),
  momento bigint NOT NULL,
  PRIMARY KEY (aviso, vecino)
);

CREATE TABLE IF NOT EXISTS denuncias (
  aviso   text NOT NULL REFERENCES avisos ON DELETE CASCADE,
  vecino  text NOT NULL REFERENCES vecinos,
  motivo  text NOT NULL,
  momento bigint NOT NULL,
  PRIMARY KEY (aviso, vecino)
);

CREATE TABLE IF NOT EXISTS fotos (
  aviso text NOT NULL REFERENCES avisos ON DELETE CASCADE,
  orden integer NOT NULL DEFAULT 0,
  jpeg  bytea NOT NULL,
  PRIMARY KEY (aviso, orden)
);
-- Las bases de antes guardaban una sola foto por aviso.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'fotos'::regclass AND attname = 'orden') THEN
    ALTER TABLE fotos ADD COLUMN orden integer NOT NULL DEFAULT 0, DROP CONSTRAINT fotos_pkey, ADD PRIMARY KEY (aviso, orden);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS comentarios (
  id       text PRIMARY KEY,
  aviso    text NOT NULL REFERENCES avisos ON DELETE CASCADE,
  vecino   text NOT NULL REFERENCES vecinos,
  texto    text NOT NULL CHECK (length(texto) <= 200),
  creado   bigint NOT NULL,
  oculto   boolean NOT NULL DEFAULT false,
  revisado boolean NOT NULL DEFAULT false,
  borrado  boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS comentarios_del_aviso ON comentarios (aviso, creado);
CREATE INDEX IF NOT EXISTS comentarios_de ON comentarios (vecino, creado);

CREATE TABLE IF NOT EXISTS denuncias_comentarios (
  comentario text NOT NULL REFERENCES comentarios ON DELETE CASCADE,
  vecino     text NOT NULL REFERENCES vecinos,
  motivo     text NOT NULL,
  momento    bigint NOT NULL,
  PRIMARY KEY (comentario, vecino)
);

-- Las cuentas de cada aviso salen siempre de sus votos.
CREATE OR REPLACE FUNCTION contar_votos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE el text := coalesce(NEW.aviso, OLD.aviso);
BEGIN
  -- Primero se toma el aviso: si dos personas votan a la vez, la segunda espera y cuenta las dos.
  PERFORM 1 FROM avisos WHERE id = el FOR NO KEY UPDATE;
  UPDATE avisos SET
    sigue   = (SELECT count(*) FROM votos WHERE aviso = el AND voto = 'sigue'),
    termino = (SELECT count(*) FROM votos WHERE aviso = el AND voto = 'termino'),
    visto   = greatest(creado, (SELECT max(momento) FROM votos WHERE aviso = el AND voto = 'sigue'))
  WHERE id = el;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER votos_contados AFTER INSERT OR UPDATE OR DELETE ON votos FOR EACH ROW EXECUTE FUNCTION contar_votos();
