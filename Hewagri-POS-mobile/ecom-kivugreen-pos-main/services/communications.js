import axios from 'axios';
import { endpoint, isNgrokEndpoint } from '../assets/configs/configs';
import { db } from './dbconnect/dbconnect';

import { OnInitialize, tbl_users } from './tables/tables';
import { handleLogout } from '../assets/helper/helper.restart';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Drapeau lu par l'écran de connexion après une expiration de session.
export const CLE_SESSION_EXPIREE = 'kg_session_expiree';

OnInitialize(); // initialize tables and create them if not exist

axios.interceptors.request.use(
    config => {
        config.headers['x-ecommerce-mobkgreen-api'] = `Bearer ${global.token}`;
        // Add ngrok-skip-browser-warning header when calling ngrok endpoints
        // Use "1" as value (ngrok accepts "true", "1", or any truthy value)
        // Check both the configured endpoint AND the actual request URL
        const baseURL = config.baseURL || endpoint;
        const isNgrok = baseURL?.includes('.ngrok.io') || baseURL?.includes('.ngrok-free.app') || baseURL?.includes('.ngrok.app');
        if (isNgrok) {
            config.headers['ngrok-skip-browser-warning'] = '1';
        }
        return config;
    },
    error => Promise.reject(error)
);

let sessionExpiredHandled = false;

axios.interceptors.response.use(
    response => response,
    error => {
        const er = error.response ? error.response : undefined;
        // Jeton expiré/invalide pendant l'utilisation (le contrôle de
        // LoadingScreen ne se fait qu'au démarrage) : on vide la session locale
        // et on recharge l'app, qui retombe sur l'écran de connexion. Exclut
        // les routes de connexion (mauvais mot de passe/PIN = 401 légitime).
        const reqUrl = error?.config?.url || '';
        if (er && er.status === 401 && global.token && !/\/users\/user\//.test(reqUrl) && !sessionExpiredHandled) {
            sessionExpiredHandled = true;
            console.warn('[communications] 401 - session expirée, retour à la connexion');
            // Mémorisé AVANT le rechargement : l'écran de connexion affiche
            // alors « session expirée » au lieu d'un retour inexpliqué.
            AsyncStorage.setItem(CLE_SESSION_EXPIREE, '1')
                .catch(() => { })
                .finally(() => handleLogout(null, onDeconnextion));
        }
        return er ? er : Promise.reject(error);
    }
);

export const timeout = 25000;

export const onRunInsertQRY = async ({ columns, dot, table, values, options }, cb) => {
    try {
        console.log('[communications] onRunInsertQRY: inserting into', table);
        console.log('[communications] Columns:', columns);
        console.log('[communications] Values:', values);
        // Extract the realid (first value) to fetch the specific record after insert
        const realid = values && values[0] ? values[0] : null;
        db.transaction(
            (tx) => {
                // Insert first, then select in the success callback to ensure proper order
                tx.executeSql(`insert into ${table} (${columns}) values (${dot})`, values,
                    (_, insertResult) => {
                        console.log('[communications] Insert result:', insertResult);
                        // Select the specific record by id (which equals realid for real users)
                        // Seed users have uuid as id, real users have realid as id
                        const selectSql = realid
                            ? `select * from ${table} where id = '${realid}'`
                            : `select * from ${table} order by crearedon desc limit 1`;
                        console.log('[communications] Select SQL:', selectSql);
                        tx.executeSql(selectSql, [], (_, { rows }) => {
                            console.log('[communications] Select after insert, rows:', rows);
                            const result = rows && rows['_array'] && rows['_array'][0] ? rows['_array'][0] : null;
                            console.log('[communications] Inserted record:', result);
                            cb(undefined, result);
                        }, (err) => {
                            console.error('[communications] Select after insert error:', err);
                            cb(err, undefined);
                        });
                    },
                    (err) => {
                        console.error('[communications] Insert error:', err);
                        cb(err, undefined);
                    }
                );
            },
            (err) => {
                console.error('[communications] Insert transaction error:', err);
                cb(err, undefined);
            }
        );
    } catch (error) {
        console.error('[communications] onRunInsertQRY caught error:', error);
        return cb(error, undefined);
    }
};

export const onRunRawQRY = async ({ table, sql, options }, cb) => {
    try {
        db.transaction(
            (tx) => {
                tx.executeSql(`${sql}`, null,
                    (d => {
                        cb(undefined, d);
                    }), e => {
                        console.error('[communications] Raw query error:', e);
                        cb(e, undefined);
                    })
            }
        );
    } catch (error) {
        console.error('[communications] onRunRawQRY caught error:', error);
        return cb(error, undefined);
    }
};

export const onRunRemoveQRY = async ({ table, clause }, cb) => {
    try {
        db.transaction(
            (tx) => {
                // Use provided clause or default to delete all records (id >= 0 to be safe)
                const whereClause = clause ? clause : 'id >= 0';
                const sql = `delete from ${table} where ${whereClause}`;
                console.log('[communications] onRunRemoveQRY executing:', sql);
                tx.executeSql(sql, null,
                    (_, result) => {
                        // Use optional chaining for safety - result may be null on some platforms
                        const rowsAffected = result?.rowsAffected ?? 0;
                        console.log('[communications] Delete successful, rows affected:', rowsAffected);
                        cb(undefined, 'done');
                    },
                    (err) => {
                        console.error('[communications] Delete error:', err);
                        cb(err, undefined);
                    }
                );
            });
    } catch (error) {
        console.error('[communications] onRunRemoveQRY caught error:', error);
        return cb(error, undefined);
    }
};

export const onRunRetrieveQRY = async ({ table, limit }, cb) => {
    limit = limit ? limit : 1;
    try {
        db.transaction(
            (tx) => {
                // Order by crearedon desc to get the most recently logged in user first
                tx.executeSql(`select * from ${table} order by crearedon desc limit ${limit}`, [], (_, { rows }) => {
                    const result = rows['_array'] && rows['_array']['length'] ? rows['_array'] : [];
                    console.log('[communications] onRunRetrieveQRY result:', result);
                    cb(undefined, result);
                }, (err) => {
                    console.error('[communications] Query error:', err);
                    cb(err, undefined);
                });
            },
            (err) => {
                console.error('[communications] Transaction error:', err);
                cb(err, undefined);
            }
        );
    } catch (error) {
        console.error('[communications] onRunRetrieveQRY caught error:', error);
        cb(error, undefined);
    }
};

export const onRunExternalRQST = async ({ url, data, method, params }, cb) => {
    const _url = endpoint.concat('/api').concat(url);
    try {
        await axios({
            timeout,
            params: params ? params : null,
            data: data ? data : null,
            method: method ? method : "GET",
            url: _url,
        })
            .then(res => {
                return cb(undefined, { ...res['data'] });
            })
            .catch(err => {
                // Detailed error logging for debugging
                const errorDetails = {
                    message: err?.message,
                    status: err?.response?.status,
                    statusText: err?.response?.statusText,
                    data: err?.response?.data,
                    url: err?.config?.url,
                    baseURL: err?.config?.baseURL,
                    method: err?.config?.method,
                    code: err?.code,
                };
                console.error('[communications] External request error:', errorDetails);

                // Classify error type for better UI handling
                const isNetworkErrorVal = isNetworkError(err);

                const isBackendError = err?.response?.status >= 500;
                const isAuthError = err?.response?.status === 401 || err?.response?.status === 403;

                // Pass structured error to callback so UI can display details
                const structuredError = new Error(err?.message || 'Request failed');
                structuredError.status = err?.response?.status;
                structuredError.data = err?.response?.data;
                structuredError.url = err?.config?.url;
                structuredError.baseURL = err?.config?.baseURL;
                structuredError.method = err?.config?.method;
                structuredError.code = err?.code;
                structuredError.isNetworkError = isNetworkErrorVal;
                // Réponse du serveur conservée : l'écran distingue un refus (PIN faux,
                // compte bloqué, trop de tentatives) d'une vraie coupure réseau.
                structuredError.response = err?.response;
                structuredError.isBackendError = isBackendError;
                structuredError.isAuthError = isAuthError;
                return cb(structuredError, undefined);
            });
    } catch (error) {
        console.error('[communications] onRunExternalRQST caught error:', {
            message: error?.message,
            stack: error?.stack,
            status: error?.response?.status,
            data: error?.response?.data,
            url: error?.config?.url,
        });
        // Pass structured error to callback
        const structuredError = new Error(error?.message || 'Request failed');
        structuredError.status = error?.response?.status;
        structuredError.data = error?.response?.data;
        structuredError.url = error?.config?.url;
        structuredError.isNetworkError = isNetworkError(error);
        structuredError.response = error?.response;
        structuredError.isBackendError = error?.response?.status >= 500;
        structuredError.isAuthError = error?.response?.status === 401 || error?.response?.status === 403;
        return cb(structuredError, undefined);
    }
};

// Helper function to detect network errors (ECONNREFUSED, ERR_NETWORK, Network Error, no response)
// Works on both native and web where axios behavior differs
export const isNetworkError = (error: any): boolean => {
    if (!error) return false;
    // Axios on web: no response, message "Network Error", code "ERR_NETWORK"
    // Axios on native: code "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"
    return !error?.response && (
        error?.message === 'Network Error' ||
        error?.message?.includes('Network Error') ||
        error?.code === 'ECONNREFUSED' ||
        error?.code === 'ERR_NETWORK' ||
        error?.code === 'ENOTFOUND' ||
        error?.code === 'ETIMEDOUT' ||
        error?.message?.includes('ECONNREFUSED') ||
        error?.message?.includes('Connection refused') ||
        error?.message?.includes('timeout')
    );
};

export const onDeconnextion = async (cb) => {
    try {
        db.transaction(
            (tx) => {
                //   tx.executeSql(`delete from __tbl_t_historiques where id <> 0`, null);
                //   tx.executeSql(`delete from __tbl_t_surveys where id <> 0`, null);
                tx.executeSql(`delete from ${tbl_users} where id <> 0`, null);
            },
            err => {
                console.error('[communications] Deconnexion transaction error:', err);
                cb(err, undefined);
            },
            done => {
                cb(undefined, "done");
            },
            err => {
                console.error("[communications] Error on deconnexion => ", err);
            }
        );
    } catch (error) {
        console.error("[communications] onDeconnextion caught error:", error);
        cb(error, undefined);
    }
};