declare module 'virtual:portfolio-engine' {
 export const markup: string;
 export const legacyCss: string;
 export const version: number;
 export function boot(environment: unknown): import('./contracts').Engine;
}
