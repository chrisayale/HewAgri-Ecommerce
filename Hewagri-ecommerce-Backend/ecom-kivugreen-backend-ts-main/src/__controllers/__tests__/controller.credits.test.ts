import { Request, Response } from 'express';
import moment from 'moment';

// Same pattern as controller.users.test.ts: mock connecte's define/transaction
// so every model file imported transitively stays DB-free, and mock only
// the specific models/services this controller actually touches.
jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

jest.mock('../../__models', () => ({ Users: class {} }));
jest.mock('../../__models/model.credits', () => {
  class Credits {
    static belongsTo = jest.fn();
    static findOne = jest.fn();
    static findAll = jest.fn();
  }
  return { Credits };
});
jest.mock('../../__models/model.banks', () => {
  class Banks { }
  (Banks as any).findOne = jest.fn();
  return { Banks };
});
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue(undefined) } }));

import { __controllersCredits } from '../controller.credits';
import { Credits } from '../../__models/model.credits';
import { Banks } from '../../__models/model.banks';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function fakeCredit(overrides: Record<string, any>) {
  const credit: any = new (Credits as any)();
  credit.update = jest.fn().mockResolvedValue(credit);
  credit.toJSON = () => ({
    status: 0,
    periode_remboursement: 6,
    retard_max_jours: 0,
    __tbl_ecom_user: { phone: '+243810000000', nom: 'X', postnom: 'Y' },
    montant: 1000,
    currency: 'USD',
    motif: 'test',
    ...overrides,
  });
  return credit;
}

describe('controller.credits.validate / changestatus (approval workflow -> repayment init)', () => {
  beforeEach(() => {
    ((Banks as any).findOne as jest.Mock).mockReset().mockResolvedValue(new (Banks as any)());
    ((Credits as any).findOne as jest.Mock).mockReset();
  });

  it('validate(): initializes date_validation/date_echeance/statut_remboursement when state=1', async () => {
    const credit = fakeCredit({ status: 0, periode_remboursement: 6 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { id_credit: '1' },
      body: { state: 1 },
      currentuser: { __id: 1, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.validate(req, res);
    await new Promise(process.nextTick);

    expect(credit.update).toHaveBeenCalled();
    const maj = credit.update.mock.calls[0][0];
    expect(maj.statut_remboursement).toBe('en_cours');
    expect(maj.date_validation).toBeInstanceOf(Date);
    const attendu = moment(maj.date_validation).add(6, 'months').toDate();
    expect(maj.date_echeance.getTime()).toBe(attendu.getTime());
  });

  it('validate(): does NOT touch repayment fields for a non-approval state (e.g. 2 = en examen)', async () => {
    const credit = fakeCredit({ status: 0 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { id_credit: '1' },
      body: { state: 2 },
      currentuser: { __id: 1, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.validate(req, res);
    await new Promise(process.nextTick);

    const maj = credit.update.mock.calls[0][0];
    expect(maj.statut_remboursement).toBeUndefined();
    expect(maj.date_echeance).toBeUndefined();
  });

  it('changestatus(): initializes repayment fields when state=1', async () => {
    const credit = fakeCredit({ status: 0, periode_remboursement: 12 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { id_credit: '1' },
      body: { state: 1 },
      currentuser: { __id: 1, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.changestatus(req, res);
    await new Promise(process.nextTick);

    const maj = credit.update.mock.calls[0][0];
    expect(maj.statut_remboursement).toBe('en_cours');
    expect(maj.date_validation).toBeInstanceOf(Date);
  });
});

describe('controller.credits.updateRemboursement (repayment tracking, separate from approval status)', () => {
  beforeEach(() => {
    ((Credits as any).findOne as jest.Mock).mockReset();
    ((Banks as any).findOne as jest.Mock).mockReset();
  });

  it('rejects an invalid statut_remboursement value', async () => {
    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'autre' },
      currentuser: { __id: 1, roles: [1] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Credits as any).findOne).not.toHaveBeenCalled();
  });

  it('404s when the credit does not exist', async () => {
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = {
      params: { idcredit: '99' },
      body: { statut_remboursement: 'solde' },
      currentuser: { __id: 1, roles: [1] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('409s (Conflict) when the credit is not yet validated', async () => {
    const credit = fakeCredit({ status: 0 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);
    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'solde' },
      currentuser: { __id: 1, roles: [1] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(credit.update).not.toHaveBeenCalled();
  });

  it('403s a non-bank, non-super_admin caller on a "cooperative" credit', async () => {
    const credit = fakeCredit({ status: 1, type_credit: 'cooperative', id_cooperative: 5 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);
    ((Banks as any).findOne as jest.Mock).mockResolvedValue(null); // caller is not a bank responsible

    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'solde' },
      currentuser: { __id: 2, roles: [3], id_cooperative: 5 }, // manager of that coop, but not the bank
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(credit.update).not.toHaveBeenCalled();
  });

  it('lets the responsible bank update a "cooperative" credit', async () => {
    const credit = fakeCredit({ status: 1, type_credit: 'cooperative', id_cooperative: 5 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);
    ((Banks as any).findOne as jest.Mock).mockResolvedValue(new (Banks as any)());

    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'solde' },
      currentuser: { __id: 9, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(credit.update).toHaveBeenCalled();
    expect(credit.update.mock.calls[0][0].date_remboursement_effectif).toBeInstanceOf(Date);
  });

  it('403s a coop manager from ANOTHER cooperative on a "member" credit', async () => {
    const credit = fakeCredit({ status: 1, type_credit: 'member', id_cooperative: 5 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'en_cours' },
      currentuser: { __id: 2, roles: [3], id_cooperative: 9 },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('lets a manager (role 3) of the SAME cooperative update a "member" credit', async () => {
    const credit = fakeCredit({ status: 1, type_credit: 'member', id_cooperative: 5 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'defaut', retard_max_jours: 45 },
      currentuser: { __id: 2, roles: [3], id_cooperative: 5 },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(credit.update).toHaveBeenCalledWith(expect.objectContaining({ statut_remboursement: 'defaut', retard_max_jours: 45 }));
  });

  it('retard_max_jours is monotonic: a lower reported value keeps the previously stored maximum', async () => {
    const credit = fakeCredit({ status: 1, type_credit: 'member', id_cooperative: 5, retard_max_jours: 60 });
    ((Credits as any).findOne as jest.Mock).mockResolvedValue(credit);

    const req = {
      params: { idcredit: '1' },
      body: { statut_remboursement: 'en_cours', retard_max_jours: 10 },
      currentuser: { __id: 2, roles: [3], id_cooperative: 5 },
    } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.updateRemboursement(req, res);

    expect(credit.update).toHaveBeenCalledWith(expect.objectContaining({ retard_max_jours: 60 }));
  });
});

describe('controller.credits.dossierCreditsAnterieurs* (mapping DB -> kivugreen_rapport_credit)', () => {
  beforeEach(() => {
    ((Credits as any).findAll as jest.Mock).mockReset();
  });

  function fakeRow(data: Record<string, any>) {
    return { toJSON: () => data };
  }

  it('dossierCreditsAnterieursMembre: queries by id_user and maps only validated/tracked credits', async () => {
    ((Credits as any).findAll as jest.Mock).mockResolvedValue([
      fakeRow({ status: 1, statut_remboursement: 'solde', retard_max_jours: 0, date_validation: '2024-01-10' }),
      fakeRow({ status: 0, statut_remboursement: null }), // pending, excluded
    ]);

    const req = { params: { id_membre: '42' } } as unknown as Request;
    const res = mockRes();
    await __controllersCredits.dossierCreditsAnterieursMembre(req, res);

    expect((Credits as any).findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_user: '42' },
    }));
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.credits_anterieurs).toEqual([{ annee: 2024, statut: 'solde', retard_max_jours: 0 }]);
  });

  it('dossierCreditsAnterieursCooperative: queries by id_cooperative AND type_credit=cooperative', async () => {
    ((Credits as any).findAll as jest.Mock).mockResolvedValue([]);

    const req = { params: { id_cooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllersCredits.dossierCreditsAnterieursCooperative(req, res);

    expect((Credits as any).findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_cooperative: '5', type_credit: 'cooperative' },
    }));
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.credits_anterieurs).toEqual([]);
  });
});
