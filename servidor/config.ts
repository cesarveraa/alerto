const { env } = process;
export const base = env.BASE_URL ?? 'postgres://alerto:alerto@127.0.0.1:5433/alerto';
export const puerto = Number(env.PUERTO ?? 3002);
export const https = env.HTTPS === '1';
export const intermedios = Number(env.INTERMEDIOS ?? 0);
export const claveModeracion = env.CLAVE_MODERACION || undefined;
if (claveModeracion && claveModeracion.length < 12) throw new Error('CLAVE_MODERACION tiene que tener al menos 12 letras.');
