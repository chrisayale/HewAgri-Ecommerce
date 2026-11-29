import 'express';

declare global {
  namespace Express {
    interface Request {
      cooperativeFilter?: {
        id_cooperative: number;
      } | null;
      currentuser?: any;
    }
  }
}

export {};