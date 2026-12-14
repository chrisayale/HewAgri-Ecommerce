import { Users } from './model.users';
import { Extras } from './model.extras';
import { Hasmembers } from './model.hasmembers';
import { Cooperatives } from './model.cooperatives';
import { Provinces } from './model.provinces';
import { Territoires } from './model.territoires';
import { Villages } from './model.villages';
import { Parcelles } from './model.parcelles';
import { Pays } from './model.pays';
import { Chefferies } from './model.chefferies';
import { Groupements } from './model.groupements';

import { Op } from 'sequelize';
import * as connect from '../__databases/connecte'

export {
    connect,
    Op,
    Users,
    Extras,
    Hasmembers,
    Cooperatives,
    Provinces,
    Territoires,
    Villages,
    Parcelles,
    Pays,
    Chefferies,
    Groupements
}
