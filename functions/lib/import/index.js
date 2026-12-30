#!/usr/bin/env node
"use strict";
/*
 * Copyright 2022 Meilisearch
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.retrieveCollectionFromFirestore = void 0;
const firebase_admin_1 = __importStar(require("firebase-admin"));
const config_1 = require("./config");
const logs = __importStar(require("../logs"));
const meilisearch_adapter_1 = require("../meilisearch-adapter");
const create_index_1 = require("../meilisearch/create-index");
const run = async () => {
    // Retrieve all arguments from the commande line.
    const config = await (0, config_1.parseConfig)();
    // Initialize Firebase using the Google Credentials in the GOOGLE_APPLICATION_CREDENTIALS environment variable.
    firebase_admin_1.default.initializeApp({
        credential: firebase_admin_1.credential.applicationDefault(),
        databaseURL: `https://${config.projectId}.firebaseio.com`,
    });
    const database = (0, firebase_admin_1.firestore)();
    // Initialize Meilisearch index.
    const index = (0, create_index_1.initMeilisearchIndex)(config.meilisearch);
    await retrieveCollectionFromFirestore(database, config, index);
};
/**
 * Retrieves a collection or collection group in Firestore and aggregates the data.
 * @param {FirebaseFirestore.Firestore} database
 * @param {CLIConfig} config
 * @param {Index} index
 */
async function retrieveCollectionFromFirestore(database, config, index) {
    var _a;
    const batch = parseInt(config.batchSize);
    let query;
    let total = 0;
    let batches = 0;
    let lastDocument = null;
    let lastBatchSize = batch;
    while (lastBatchSize === batch) {
        if (config.queryCollectionGroup) {
            query = database.collectionGroup(config.sourceCollectionPath).limit(batch);
        }
        else {
            query = database.collection(config.sourceCollectionPath).limit(batch);
        }
        if (lastDocument !== null) {
            query = query.startAfter(lastDocument);
        }
        const snapshot = await query.get();
        const docs = snapshot.docs;
        if (docs.length === 0)
            break;
        batches++;
        total += await sendDocumentsToMeilisearch(docs, index, ((_a = config.meilisearch) === null || _a === void 0 ? void 0 : _a.fieldsToIndex) || '');
        logs.importProgress(total, batches);
        lastDocument = docs[docs.length - 1];
        lastBatchSize = docs.length;
    }
    logs.importData(total, batches);
    return total;
}
exports.retrieveCollectionFromFirestore = retrieveCollectionFromFirestore;
/**
 * Adapts documents and indexes them in Meilisearch.
 * @param {Change<DocumentSnapshot>} docs
 * @param {Index} index
 * @param {string} fieldsToIndex list of fields added in the document send to Meilisearch.
 */
async function sendDocumentsToMeilisearch(docs, index, fieldsToIndex) {
    const document = docs.map(snapshot => {
        return (0, meilisearch_adapter_1.adaptDocumentForMeilisearch)(snapshot.id, snapshot, fieldsToIndex);
    });
    try {
        await index.addDocuments(document, { primaryKey: '_firestore_id' });
    }
    catch (e) {
        logs.error(e);
        return 0;
    }
    return document.length;
}
if (require.main === module) {
    void run();
}
