// qr.js : générateur de matrice QR (dépendance de react-qr-code), sans types publiés.
declare module "qr.js/lib/QRCode" {
  export default class QRCode {
    constructor(typeNumber: number, errorCorrectLevel: number);
    addData(data: string): void;
    make(): void;
    modules: boolean[][];
  }
}
declare module "qr.js/lib/ErrorCorrectLevel" {
  const niveaux: { L: number; M: number; Q: number; H: number };
  export default niveaux;
}
