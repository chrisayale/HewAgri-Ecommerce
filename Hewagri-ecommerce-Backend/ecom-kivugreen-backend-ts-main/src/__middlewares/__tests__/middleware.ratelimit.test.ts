import { ipClient } from '../middleware.ratelimit';

const req = (headers: Record<string, string>, ip = '172.18.0.5') => ({ headers, ip } as any);

describe('ipClient — quota de connexion par visiteur derrière Cloudflare + Caddy', () => {
    it("prend l'IP transmise par Cloudflare", () => {
        expect(ipClient(req({ 'cf-connecting-ip': '41.243.10.7', 'x-real-ip': '41.243.10.7' }))).toBe('41.243.10.7');
    });
    it('se rabat sur X-Real-IP posé par Caddy', () => {
        expect(ipClient(req({ 'x-real-ip': '197.157.1.2' }))).toBe('197.157.1.2');
    });
    it("garde la première adresse d'une liste", () => {
        expect(ipClient(req({ 'cf-connecting-ip': '41.243.10.7, 10.0.0.1' }))).toBe('41.243.10.7');
    });
    it("sans en-tête (accès direct, dev), utilise l'IP de la connexion", () => {
        expect(ipClient(req({}))).toBe('172.18.0.5');
    });
    it('deux visiteurs derrière le même proxy ont des clés différentes', () => {
        expect(ipClient(req({ 'cf-connecting-ip': '41.243.10.7' }))).not.toBe(ipClient(req({ 'cf-connecting-ip': '102.68.4.9' })));
    });
});
