-- ==========================================================
-- SACOENTRADA — Estructura de la base de datos (MySQL 8 / MariaDB 10.5+)
-- Crea todas las tablas desde cero y vacías. Si ya existen, las borra antes.
-- Uso: npm run db:instalar   (usa los datos de conexión del .env)
-- ==========================================================

CREATE DATABASE IF NOT EXISTS saco_entrada
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE saco_entrada;
SET NAMES utf8mb4;
SET time_zone = '-03:00';

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS compras;
DROP TABLE IF EXISTS sectores;
DROP TABLE IF EXISTS funciones;
DROP TABLE IF EXISTS eventos;
DROP TABLE IF EXISTS usuarios;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------
-- usuarios
--   cliente     → compra entradas y las ve en "Mis entradas"
--   organizador → además publica sus eventos y ve sus ventas
--   admin       → aprueba los eventos que publican los organizadores
-- ----------------------------------------------------------
CREATE TABLE usuarios (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre         VARCHAR(40)  NOT NULL,
  apellido       VARCHAR(40)  NOT NULL DEFAULT '',
  email          VARCHAR(120) NOT NULL COMMENT 'con esto entra',
  telefono       VARCHAR(20)  NULL COMMENT 'solo números',
  password       CHAR(60)     NOT NULL COMMENT 'hash bcrypt',
  rol            ENUM('cliente', 'organizador', 'admin') NOT NULL DEFAULT 'cliente',
  productora     VARCHAR(80)  NULL COMMENT 'nombre de la sala / productora (organizadores)',
  activo         TINYINT(1)   NOT NULL DEFAULT 1,
  mp_user_id       VARCHAR(30)  NULL COMMENT 'cuenta de Mercado Pago conectada (organizadores)',
  mp_access_token  VARCHAR(255) NULL,
  mp_refresh_token VARCHAR(255) NULL,
  mp_token_vence   DATETIME     NULL,
  mp_conectado_en  DATETIME     NULL,
  mp_prueba        TINYINT(1)   NULL COMMENT '1 = conectó una cuenta de prueba (Sandbox)',
  creado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- eventos: obras, musicales, stand-up, conciertos…
--   estado: pendiente (esperando aprobación) → publicado | rechazado; pausado = no se vende
-- ----------------------------------------------------------
CREATE TABLE eventos (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  organizador_id  INT UNSIGNED NOT NULL,
  titulo          VARCHAR(120) NOT NULL,
  slug            VARCHAR(140) NOT NULL COMMENT 'para la URL',
  categoria       VARCHAR(20)  NOT NULL COMMENT 'ver src/helpers/categorias.js',
  descripcion     TEXT         NOT NULL COMMENT 'párrafos separados por una línea en blanco',
  lugar           VARCHAR(100) NOT NULL COMMENT 'sala o teatro',
  direccion       VARCHAR(150) NULL,
  ciudad          VARCHAR(60)  NOT NULL,
  duracion_min    SMALLINT UNSIGNED NULL,
  edad_minima     TINYINT UNSIGNED NULL COMMENT 'NULL = apto todo público',
  imagen          VARCHAR(255) NULL COMMENT 'afiche',
  estado          ENUM('pendiente', 'publicado', 'pausado', 'rechazado') NOT NULL DEFAULT 'pendiente',
  motivo_rechazo  VARCHAR(255) NULL,
  destacado       TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'aparece en la portada',
  creado_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_eventos_slug (slug),
  KEY idx_eventos_estado (estado, categoria),
  KEY idx_eventos_organizador (organizador_id),
  CONSTRAINT fk_eventos_organizador FOREIGN KEY (organizador_id) REFERENCES usuarios (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- funciones: cada fecha y hora en que se presenta el evento
-- ----------------------------------------------------------
CREATE TABLE funciones (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  evento_id  INT UNSIGNED NOT NULL,
  fecha      DATETIME     NOT NULL,
  creado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_funciones_evento (evento_id, fecha),
  CONSTRAINT fk_funciones_evento FOREIGN KEY (evento_id) REFERENCES eventos (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- sectores: tipos de entrada del evento (Platea, Pullman, General…)
--   cupo = cuántas entradas hay de este sector EN CADA función
-- ----------------------------------------------------------
CREATE TABLE sectores (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  evento_id  INT UNSIGNED NOT NULL,
  nombre     VARCHAR(60)  NOT NULL,
  precio     DECIMAL(12,2) NOT NULL,
  cupo       INT UNSIGNED NOT NULL,
  creado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sectores_evento (evento_id),
  CONSTRAINT fk_sectores_evento FOREIGN KEY (evento_id) REFERENCES eventos (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- compras: entradas compradas por un cliente para una función y un sector
--   codigo: lo que se muestra en la puerta (ej: SE-7K2M9QX4)
-- ----------------------------------------------------------
CREATE TABLE compras (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo          VARCHAR(16)  NOT NULL,
  usuario_id      INT UNSIGNED NULL COMMENT 'NULL = compró sin cuenta',
  funcion_id      INT UNSIGNED NOT NULL,
  sector_id       INT UNSIGNED NOT NULL,
  cantidad        TINYINT UNSIGNED NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  cargo_servicio  DECIMAL(12,2) NOT NULL DEFAULT 0,
  total           DECIMAL(12,2) NOT NULL,
  nombre          VARCHAR(90)  NOT NULL COMMENT 'a nombre de quién',
  dni             VARCHAR(12)  NOT NULL,
  estado          ENUM('pendiente', 'confirmada', 'rechazada', 'vencida', 'cancelada') NOT NULL DEFAULT 'pendiente'
                  COMMENT 'pendiente = esperando el pago · confirmada = pagada',
  vence_en        DATETIME     NULL COMMENT 'hasta cuándo se guarda el lugar si no paga',
  mp_preferencia  VARCHAR(80)  NULL,
  mp_link         VARCHAR(500) NULL COMMENT 'link de pago de Mercado Pago',
  mp_pago_id      VARCHAR(30)  NULL,
  pagada_en       DATETIME     NULL,
  email           VARCHAR(120) NULL COMMENT 'email de quien compró (con o sin cuenta)',
  clave           CHAR(24)     NULL COMMENT 'para ver la entrada sin cuenta (va en el link)',
  email_enviado_en DATETIME    NULL COMMENT 'cuándo se mandó la entrada por email',
  comision_sitio  DECIMAL(12,2) NULL COMMENT 'parte del cargo que va al sitio (marketplace_fee)',
  ingreso_en      DATETIME     NULL COMMENT 'cuándo se escaneó en la puerta',
  ingreso_por     INT UNSIGNED NULL COMMENT 'quién la escaneó (usuario)',
  creado_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_compras_codigo (codigo),
  KEY idx_compras_usuario (usuario_id, creado_en),
  KEY idx_compras_cupo (funcion_id, sector_id, estado),
  CONSTRAINT fk_compras_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_compras_funcion FOREIGN KEY (funcion_id) REFERENCES funciones (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_compras_sector FOREIGN KEY (sector_id) REFERENCES sectores (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
