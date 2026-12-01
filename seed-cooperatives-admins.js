/**
 * Idempotent seed script for KivuGreen / Hewagri cooperatives, their dedicated
 * `@kivugreen.cd` cooperative email addresses, their cooperative presidents
 * (`COOP_ADMIN` with `@kivugreen.cd` addresses), and additional system users
 * (`@kivugreen.cd`).
 *
 * This version matches the actual database schema:
 * - Users table: __tbl_ecom_users (columns: nom, postnom, prenom, email, phone, password, uuid, isvalidated, idprovince, idterritoire, idvillage, date_naiss, sexe, hectare_cultive, createdAt, updatedAt)
 * - Cooperatives table: __tbl_ecom_cooperatives (columns: sigle, cooperative, email, phone, adresse, id_territoire, id_province, id_category, id_adjoint, id_responsable, logo, num_enregistrement, file, isformel, description, coordonnees_gps, createdAt)
 * - Roles table: __tbl_ecom_roles (columns: role, description, createdAt, updatedAt, deletedAt)
 * - Hasroles table: __tbl_ecom_hasroles (columns: TblEcomUserId, TblEcomRoleId, createdAt, updatedAt)
 *
 * Usage:
 *   node seed-cooperatives-admins.js
 *
 * Environment variables (optional):
 *   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
 *   DEFAULT_USER_PASSWORD
 *   SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_PASSWORD
 */

const mysql = require('mysql2/promise');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root',
  database: process.env.DB_NAME || 'kivugreen_dev',
  allowPublicKeyRetrieval: true,
};

const DEFAULT_USER_PASSWORD =
  process.env.DEFAULT_USER_PASSWORD || 'hewagri@2026';

// Table names
const USERS_TABLE = '__tbl_ecom_users';
const COOPERATIVES_TABLE = '__tbl_ecom_cooperatives';
const ROLES_TABLE = '__tbl_ecom_roles';
const HASROLES_TABLE = '__tbl_ecom_hasroles';

// Password hashing using crypto.scryptSync (same as backend)
function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function slugifyEmailPart(text) {
  if (!text) return '';
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.$/g, '');
}

function buildKivugreenEmail(name, fallbackPrefix = 'user') {
  const slug = slugifyEmailPart(name);
  return `${slug || fallbackPrefix}@kivugreen.cd`;
}

// Parse full name into nom, postnom, prenom (Congolese naming convention)
function parseFullName(fullName) {
  if (!fullName) return { nom: '', postnom: '', prenom: '' };

  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) {
    return { nom: parts[0], postnom: '', prenom: '' };
  } else if (parts.length === 2) {
    return { nom: parts[0], postnom: parts[1], prenom: '' };
  } else {
    // First part = nom, second = postnom, rest = prenom
    return {
      nom: parts[0],
      postnom: parts[1],
      prenom: parts.slice(2).join(' ')
    };
  }
}

// Territory and province mapping from name to ID (based on seed data)
const TERRITORY_MAP = {
  'Rutshuru': 1,
  'Lubero': 2,
  'Masisi': 3,
  'Nyiragongo': 4,
  'Kalehe': 5,
};

const PROVINCE_MAP = {
  'Nord-Kivu': 1,
  'Sud-Kivu': 2,
};

const cooperativesData = [
  {
    "index": 1,
    "code": "COOP-001",
    "name": "CEEC/TO",
    "email": "ceec.to@kivugreen.cd",
    "territory": "Rutshuru",
    "province": "Nord-Kivu",
    "location": "Village Tongo",
    "products": "Haricot, Maïs, Banane, Manioc",
    "volume_kg_jan_oct_2026": 40591000,
    "admin": {
      "full_name": "Muhindo Pulenda",
      "phone": "+243 898 896 244",
      "email": "muhindo.pulenda@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 2,
    "code": "COOP-002",
    "name": "LAPBD",
    "email": "lapbd@kivugreen.cd",
    "territory": "Rutshuru",
    "province": "Nord-Kivu",
    "location": "Groupement Jomba",
    "products": "Riz, Haricot, Maïs, Légumes",
    "volume_kg_jan_oct_2026": 26689000,
    "admin": {
      "full_name": "Mandela Ngarambe",
      "phone": "+243 976 724 980",
      "email": "mandela.ngarambe@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 3,
    "code": "COOP-003",
    "name": "COOP/KANYUNDO",
    "email": "coop.kanyundo@kivugreen.cd",
    "territory": "Rutshuru",
    "province": "Nord-Kivu",
    "location": "Village Kanyundu",
    "products": "Banane, Manioc, Haricot, Soja",
    "volume_kg_jan_oct_2026": 37644000,
    "admin": {
      "full_name": "Yvone Mahirwa",
      "phone": "+243 998 926 610",
      "email": "yvone.mahirwa@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 4,
    "code": "COOP-004",
    "name": "TUUNGANE (TOUNGANE)",
    "email": "tuungane.toungane@kivugreen.cd",
    "territory": "Rutshuru",
    "province": "Nord-Kivu",
    "location": "—",
    "products": "Maïs, Haricot, Pomme de terre, Légumes",
    "volume_kg_jan_oct_2026": 44423000,
    "admin": {
      "full_name": "Wendera Etienne",
      "phone": "+243 978 121 020",
      "email": "wendera.etienne@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 5,
    "code": "COOP-005",
    "name": "COOMSAK",
    "email": "coomsak@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Katondi",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 42306000,
    "admin": {
      "full_name": "Kambere Syaminya",
      "phone": "+243 971 686 102",
      "email": "kambere.syaminya@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 6,
    "code": "COOP-006",
    "name": "COOPROAGRI",
    "email": "cooproagri@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Mighobwe",
    "products": "Haricot, Pomme de terre, Soja, Maïs",
    "volume_kg_jan_oct_2026": 34365000,
    "admin": {
      "full_name": "Muhindo Tafuteni",
      "phone": "+243 994 007 473",
      "email": "muhindo.tafuteni@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 7,
    "code": "COOP-007",
    "name": "COOPUF",
    "email": "coopuf@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Lotwa",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 36859000,
    "admin": {
      "full_name": "Kahindo Kibangula",
      "phone": "+243 973 538 185",
      "email": "kahindo.kibangula@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 8,
    "code": "COOP-008",
    "name": "COPROAK",
    "email": "coproak@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Kayna",
    "products": "Maïs, Haricot, Pomme de terre, Soja",
    "volume_kg_jan_oct_2026": 50982000,
    "admin": {
      "full_name": "Mbusa Kisuba",
      "phone": "+243 991 059 548",
      "email": "mbusa.kisuba@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 9,
    "code": "COOP-009",
    "name": "COOPDL",
    "email": "coopdl@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Kanyabayonga",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 36023000,
    "admin": {
      "full_name": "Muhindo Ombeni",
      "phone": "+243 991 322 165",
      "email": "muhindo.ombeni@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 10,
    "code": "COOP-010",
    "name": "COPALU",
    "email": "copalu@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Luhofu",
    "products": "Haricot, Pomme de terre, Soja, Maïs",
    "volume_kg_jan_oct_2026": 45685000,
    "admin": {
      "full_name": "Kambale Mbuhuvi",
      "phone": "+243 993 325 383",
      "email": "kambale.mbuhuvi@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 11,
    "code": "COOP-011",
    "name": "COPAL",
    "email": "copal@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Kirumba",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 34143000,
    "admin": {
      "full_name": "Muhindo Saambili",
      "phone": "+243 972 421 990",
      "email": "muhindo.saambili@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 12,
    "code": "COOP-012",
    "name": "COOPEPABI",
    "email": "coopepabi@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Bikara",
    "products": "Maïs, Haricot, Pomme de terre, Soja",
    "volume_kg_jan_oct_2026": 26689000,
    "admin": {
      "full_name": "Kahambu Saruti",
      "phone": "+243 999 146 636",
      "email": "kahambu.saruti@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 13,
    "code": "COOP-013",
    "name": "COOAMA",
    "email": "cooama@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Masereka",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 35303000,
    "admin": {
      "full_name": "Mumbere Masingiti",
      "phone": "+243 992 848 484",
      "email": "mumbere.masingiti@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 14,
    "code": "COOP-014",
    "name": "COOAPMU",
    "email": "cooapmu@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Munyakamponyi",
    "products": "Haricot, Pomme de terre, Soja, Maïs",
    "volume_kg_jan_oct_2026": 38088000,
    "admin": {
      "full_name": "Kasereka Kahongya",
      "phone": "+243 997 036 828",
      "email": "kasereka.kahongya@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 15,
    "code": "COOP-015",
    "name": "COOEPAPKI / COOPAKI",
    "email": "cooepapki.coopaki@kivugreen.cd",
    "territory": "Lubero",
    "province": "Nord-Kivu",
    "location": "Village Kipese",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 44964000,
    "admin": {
      "full_name": "Kambale Kimyali",
      "phone": "+243 993 738 474",
      "email": "kambale.kimyali@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 16,
    "code": "COOP-016",
    "name": "NPD / NYAMITABA",
    "email": "npd.nyamitaba@kivugreen.cd",
    "territory": "Masisi",
    "province": "Nord-Kivu",
    "location": "Village Nyamitaba",
    "products": "Haricot, Pomme de terre, Banane, Légumes",
    "volume_kg_jan_oct_2026": 63434000,
    "admin": {
      "full_name": "Hamuli",
      "phone": "+243 894 044 785",
      "email": "hamuli@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 17,
    "code": "COOP-017",
    "name": "NPD / BURUNGU",
    "email": "npd.burungu@kivugreen.cd",
    "territory": "Masisi",
    "province": "Nord-Kivu",
    "location": "Village Burungu",
    "products": "Pomme de terre, Haricot, Maïs, Légumes",
    "volume_kg_jan_oct_2026": 32680000,
    "admin": {
      "full_name": "Kissa Kissa",
      "phone": "+243 896 093 943",
      "email": "kissa.kissa@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 18,
    "code": "COOP-018",
    "name": "CEVOO",
    "email": "cevoo@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Buhumba, Village Kabuye",
    "products": "Légumes, Pomme de terre, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 41916000,
    "admin": {
      "full_name": "Lumoo Kubuya David",
      "phone": "+243 990 663 522",
      "email": "lumoo.kubuya.david@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 19,
    "code": "COOP-019",
    "name": "VIJANA MAENDELEO KWETU (VMK)",
    "email": "vijana.maendeleo.kwetu.vmk@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Buhumba, Village Kabuye",
    "products": "Haricot, Légumes, Banane, Manioc",
    "volume_kg_jan_oct_2026": 62251000,
    "admin": {
      "full_name": "Kapalata Bushi",
      "phone": "+243 975 759 089",
      "email": "kapalata.bushi@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 20,
    "code": "COOP-020",
    "name": "ADLCVBG",
    "email": "adlcvbg@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Buhumba, Village Kabuye",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 50524000,
    "admin": {
      "full_name": "Musafiri Mbabazi R.",
      "phone": "+243 997 788 852",
      "email": "musafiri.mbabazi.r@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 21,
    "code": "COOP-021",
    "name": "VABDBU (ex-CODEN)",
    "email": "vabdbu.ex.coden@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Buhumba, Village Kabuye",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 43169000,
    "admin": {
      "full_name": "Bateranya Mushobora",
      "phone": "+243 995 651 876",
      "email": "bateranya.mushobora@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 22,
    "code": "COOP-022",
    "name": "UMOJA NI NGUVU",
    "email": "umoja.ni.nguvu@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Légumes, Pomme de terre, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 54224000,
    "admin": {
      "full_name": "Ishara Batachoka",
      "phone": "+243 970 769 717",
      "email": "ishara.batachoka@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 23,
    "code": "COOP-023",
    "name": "AURDA",
    "email": "aurda@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Haricot, Légumes, Banane, Manioc",
    "volume_kg_jan_oct_2026": 47550000,
    "admin": {
      "full_name": "Zawadi Dunia Françoise",
      "phone": "+243 890 368 188",
      "email": "zawadi.dunia.francoise@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 24,
    "code": "COOP-024",
    "name": "MWANGAZA 2",
    "email": "mwangaza.2@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 29613000,
    "admin": {
      "full_name": "Tumusifu Ndegeya F.",
      "phone": "+243 893 251 708",
      "email": "tumusifu.ndegeya.f@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 25,
    "code": "COOP-025",
    "name": "APECOR",
    "email": "apecor@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 37528000,
    "admin": {
      "full_name": "Aline Mutungulu",
      "phone": "+243 999 765 972",
      "email": "aline.mutungulu@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 26,
    "code": "COOP-026",
    "name": "AIVDD",
    "email": "aivdd@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Légumes, Pomme de terre, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 50957000,
    "admin": {
      "full_name": "Byiringiro Lubondo",
      "phone": "+243 893 233 911",
      "email": "byiringiro.lubondo@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 27,
    "code": "COOP-027",
    "name": "WAMAMA TUTAISHI",
    "email": "wamama.tutaishi@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Haricot, Légumes, Banane, Manioc",
    "volume_kg_jan_oct_2026": 52662000,
    "admin": {
      "full_name": "Bwira Nyashege",
      "phone": "+243 978 023 591",
      "email": "bwira.nyashege@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 28,
    "code": "COOP-028",
    "name": "UFESOR",
    "email": "ufesor@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Pomme de terre, Haricot, Légumes, Maïs",
    "volume_kg_jan_oct_2026": 43436000,
    "admin": {
      "full_name": "Rehema Mapendo",
      "phone": "+243 978 887 536",
      "email": "rehema.mapendo@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 29,
    "code": "COOP-029",
    "name": "TUTSIRANE",
    "email": "tutsirane@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Pomme de terre, Légumes, Haricot",
    "volume_kg_jan_oct_2026": 37135000,
    "admin": {
      "full_name": "Mapinduzi Murefu",
      "phone": "+243 994 328 827",
      "email": "mapinduzi.murefu@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 30,
    "code": "COOP-030",
    "name": "AFDD",
    "email": "afdd@kivugreen.cd",
    "territory": "Nyiragongo",
    "province": "Nord-Kivu",
    "location": "Cheff. Bukumu, Gr. Rusayo",
    "products": "Légumes, Pomme de terre, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 41897000,
    "admin": {
      "full_name": "Nyirahabineza Wema S.",
      "phone": "+243 894 581 889",
      "email": "nyirahabineza.wema.s@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 31,
    "code": "COOP-031",
    "name": "ACAVELEP",
    "email": "acavelep@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buhavu, Village Minova",
    "products": "Pomme de terre, Haricot, Légumes",
    "volume_kg_jan_oct_2026": 49438000,
    "admin": {
      "full_name": "Karhije Mudasi",
      "phone": "+243 997 769 676",
      "email": "karhije.mudasi@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 32,
    "code": "COOP-032",
    "name": "ACODERP",
    "email": "acoderp@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buhavu, Groupement Mbinga-Nord",
    "products": "Banane, Manioc, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 40136000,
    "admin": {
      "full_name": "Elie Zabimana",
      "phone": "+243 990 476 426",
      "email": "elie.zabimana@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 33,
    "code": "COOP-033",
    "name": "ADSE",
    "email": "adse@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buloho, Village Bunyakiri",
    "products": "Haricot, Maïs, Manioc, Banane",
    "volume_kg_jan_oct_2026": 39225000,
    "admin": {
      "full_name": "Kobaahoze Chihiza",
      "phone": "+243 974 169 338",
      "email": "kobaahoze.chihiza@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 34,
    "code": "COOP-034",
    "name": "APUDEA",
    "email": "apudea@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buhavu, Groupement Ziralo",
    "products": "Riz, Haricot, Soja, Maïs",
    "volume_kg_jan_oct_2026": 42081000,
    "admin": {
      "full_name": "Pasteur Bernard",
      "phone": "+243 973 193 003",
      "email": "pasteur.bernard@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 35,
    "code": "COOP-035",
    "name": "AMADEJO",
    "email": "amadejo@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buloho, Village Bitale",
    "products": "Pomme de terre, Haricot, Légumes",
    "volume_kg_jan_oct_2026": 34339000,
    "admin": {
      "full_name": "Uwimana Clémentine",
      "phone": "+243 990 388 556",
      "email": "uwimana.clementine@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  },
  {
    "index": 36,
    "code": "COOP-036",
    "name": "AMADEKA",
    "email": "amadeka@kivugreen.cd",
    "territory": "Kalehe",
    "province": "Sud-Kivu",
    "location": "Cheff. de Buhavu, Village Nyabibwe",
    "products": "Banane, Manioc, Maïs, Haricot",
    "volume_kg_jan_oct_2026": 51861000,
    "admin": {
      "full_name": "Xaverine",
      "phone": "+243 995 615 554",
      "email": "xaverine@kivugreen.cd",
      "role": "COOP_ADMIN"
    }
  }
];

const additionalUsersData = [
  {
    "full_name": "Super Admin KivuGreen",
    "email": "admin@kivugreen.cd",
    "phone": "",
    "role": "SUPER_ADMIN"
  },
  {
    "full_name": "Directeur Technique KivuGreen",
    "email": "cto@kivugreen.cd",
    "phone": "",
    "role": "TECH_ADMIN"
  },
  {
    "full_name": "Directrice des Opérations KivuGreen",
    "email": "operations@kivugreen.cd",
    "phone": "",
    "role": "OPS_ADMIN"
  },
  {
    "full_name": "Support & Gestion Hewagri",
    "email": "hewagri@kivugreen.cd",
    "phone": "",
    "role": "PLATFORM_ADMIN"
  }
];

async function tableExists(connection, tableName) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.tables
     WHERE table_schema = ? AND table_name = ?`,
    [dbConfig.database, tableName]
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function getTableColumns(connection, tableName) {
  const [rows] = await connection.execute(
    `SELECT COLUMN_NAME
     FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ?`,
    [dbConfig.database, tableName]
  );
  return new Set(rows.map((r) => String(r.COLUMN_NAME).toLowerCase()));
}

async function ensureRoleExists(connection, roleName) {
  const [existing] = await connection.execute(
    `SELECT id FROM ${ROLES_TABLE} WHERE role = ? LIMIT 1`,
    [roleName]
  );

  if (existing.length > 0) {
    return existing[0].id;
  }

  const [result] = await connection.execute(
    `INSERT INTO ${ROLES_TABLE} (role, description, createdAt, updatedAt) VALUES (?, ?, NOW(), NOW())`,
    [roleName, `Role for ${roleName}`]
  );

  console.log(`Created role: ${roleName} (id=${result.insertId})`);
  return result.insertId;
}

async function upsertUser(connection, userSpec, defaultHash) {
  const email = (userSpec.email || buildKivugreenEmail(userSpec.full_name, 'membre')).toLowerCase();
  const passwordHash = userSpec.password
    ? hashPassword(userSpec.password)
    : defaultHash;

  const nameParts = parseFullName(userSpec.full_name);

  // Check if user exists by email
  const [existing] = await connection.execute(
    `SELECT id FROM ${USERS_TABLE} WHERE LOWER(email) = ? LIMIT 1`,
    [email]
  );

  let userId;

  if (existing.length > 0) {
    userId = existing[0].id;

    // Update user
    await connection.execute(
      `UPDATE ${USERS_TABLE} SET
        nom = ?,
        postnom = ?,
        prenom = ?,
        phone = ?,
        password = ?,
        isvalidated = 1,
        updatedAt = NOW()
      WHERE id = ?`,
      [nameParts.nom, nameParts.postnom, nameParts.prenom, userSpec.phone || null, passwordHash, userId]
    );

    console.log(`Updated user: ${email} (id=${userId})`);
  } else {
    // Create new user
    const [result] = await connection.execute(
      `INSERT INTO ${USERS_TABLE}
        (nom, postnom, prenom, email, phone, password, uuid, isvalidated, hectare_cultive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, NOW(), NOW())`,
      [nameParts.nom, nameParts.postnom, nameParts.prenom, email, userSpec.phone || null, passwordHash, uuidv4()]
    );

    userId = result.insertId;
    console.log(`Created user: ${email} (id=${userId})`);
  }

  // Assign role
  if (userSpec.role) {
    const roleId = await ensureRoleExists(connection, userSpec.role);

    // Check if user already has this role
    const [hasRole] = await connection.execute(
      `SELECT id FROM ${HASROLES_TABLE} WHERE TblEcomUserId = ? AND TblEcomRoleId = ? LIMIT 1`,
      [userId, roleId]
    );

    if (hasRole.length === 0) {
      await connection.execute(
        `INSERT INTO ${HASROLES_TABLE} (TblEcomUserId, TblEcomRoleId, createdAt, updatedAt) VALUES (?, ?, NOW(), NOW())`,
        [userId, roleId]
      );
      console.log(`  Assigned role ${userSpec.role} to user ${email}`);
    }
  }

  return userId;
}

async function upsertCooperative(connection, item, adminUserId) {
  const coopEmail = (item.email || buildKivugreenEmail(item.name, item.code)).toLowerCase();

  const territoryId = TERRITORY_MAP[item.territory] || null;
  const provinceId = PROVINCE_MAP[item.province] || null;

  // Check if cooperative exists by sigle (code)
  const [existing] = await connection.execute(
    `SELECT id FROM ${COOPERATIVES_TABLE} WHERE sigle = ? LIMIT 1`,
    [item.code]
  );

  if (existing.length > 0) {
    const coopId = existing[0].id;

    // Update cooperative
    await connection.execute(
      `UPDATE ${COOPERATIVES_TABLE} SET
        cooperative = ?,
        email = ?,
        phone = ?,
        adresse = ?,
        id_territoire = ?,
        id_province = ?,
        id_responsable = ?,
        updatedAt = NOW()
      WHERE id = ?`,
      [item.name, coopEmail, item.admin.phone, item.location, territoryId, provinceId, adminUserId, coopId]
    );

    console.log(`Updated cooperative: "${item.name}" (sigle=${item.code}, id=${coopId})`);
  } else {
    // Create new cooperative
    const [result] = await connection.execute(
      `INSERT INTO ${COOPERATIVES_TABLE}
        (sigle, cooperative, email, phone, adresse, id_territoire, id_province, id_responsable, isformel, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
      [item.code, item.name, coopEmail, item.admin.phone, item.location, territoryId, provinceId, adminUserId]
    );

    console.log(`Created cooperative: "${item.name}" (sigle=${item.code}, id=${result.insertId})`);
  }
}

async function seedCooperativesAndUsers() {
  let connection;
  const defaultHash = hashPassword(DEFAULT_USER_PASSWORD);

  try {
    connection = await mysql.createConnection(dbConfig);
    console.log(`Connected to "${dbConfig.database}" (${dbConfig.host}:${dbConfig.port}).`);

    const hasUsers = await tableExists(connection, USERS_TABLE);
    const hasCoops = await tableExists(connection, COOPERATIVES_TABLE);
    const hasRoles = await tableExists(connection, ROLES_TABLE);
    const hasHasRoles = await tableExists(connection, HASROLES_TABLE);

    if (!hasUsers) {
      throw new Error(`Table "${USERS_TABLE}" does not exist in database.`);
    }
    if (!hasCoops) {
      throw new Error(`Table "${COOPERATIVES_TABLE}" does not exist in database.`);
    }
    if (!hasRoles) {
      throw new Error(`Table "${ROLES_TABLE}" does not exist in database.`);
    }
    if (!hasHasRoles) {
      throw new Error(`Table "${HASROLES_TABLE}" does not exist in database.`);
    }

    await connection.beginTransaction();

    // 1. Seed additional platform/staff users with @kivugreen.cd emails
    const extraUsers = [...additionalUsersData];
    if (process.env.SEED_SUPER_ADMIN_EMAIL) {
      extraUsers[0] = {
        ...extraUsers[0],
        email: process.env.SEED_SUPER_ADMIN_EMAIL,
        password: process.env.SEED_SUPER_ADMIN_PASSWORD,
      };
    }

    for (const u of extraUsers) {
      await upsertUser(connection, u, defaultHash);
    }

    // 2. Seed each cooperative and its president (COOP_ADMIN)
    for (const item of cooperativesData) {
      // First create/update the admin user
      const adminUserId = await upsertUser(connection, {
        full_name: item.admin.full_name,
        phone: item.admin.phone,
        email: item.admin.email,
        role: item.admin.role,
      }, defaultHash);

      // Then create/update the cooperative linked to this admin
      await upsertCooperative(connection, item, adminUserId);
    }

    await connection.commit();
    console.log(
      `\nDone: processed ${cooperativesData.length} cooperatives and ${extraUsers.length} additional users.`
    );
    console.log(`All users have password: ${DEFAULT_USER_PASSWORD}`);
  } catch (err) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (_) {}
    }
    console.error('Seed failed:', err);
    if (err.code) console.error('  code:', err.code);
    if (err.errno) console.error('  errno:', err.errno);
    if (err.sqlMessage) console.error('  sqlMessage:', err.sqlMessage);
    if (err.sqlState) console.error('  sqlState:', err.sqlState);
    if (err.stack) console.error('  stack:', err.stack);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

seedCooperativesAndUsers();