import { expect, jest, test } from '@jest/globals'
import { retrieveCollectionFromFirestore } from '../src/import'
import { CLIConfig } from '../src/import/config'
import * as logs from '../src/logs'
import { Index } from '../src/types'

jest.mock('../src/logs')

test('reports cumulative submissions during the import', async () => {
  const makeDocument = (id: string) => ({ id, data: () => ({ title: id }) })
  const firstPage = ['first', 'second'].map(makeDocument)
  const secondPage = ['third', 'fourth'].map(makeDocument)
  const get = jest
    .fn<() => Promise<{ docs: typeof firstPage }>>()
    .mockResolvedValueOnce({ docs: firstPage })
    .mockImplementationOnce(() => {
      expect(logs.importProgress).toHaveBeenNthCalledWith(1, 2, 1)
      expect(logs.importData).not.toHaveBeenCalled()
      return Promise.resolve({ docs: secondPage })
    })
    .mockResolvedValueOnce({ docs: [] })
  const query = { get, startAfter: jest.fn(() => query) }
  const database = {
    collection: () => ({ limit: () => query }),
  } as unknown as FirebaseFirestore.Firestore
  const config: CLIConfig = {
    projectId: 'test-project',
    sourceCollectionPath: 'posts',
    queryCollectionGroup: false,
    batchSize: '2',
    meilisearch: { host: 'http://localhost', apiKey: '', indexUid: 'posts' },
  }
  const submissionError = new Error('Submission rejected')
  const addDocuments = jest
    .fn<() => Promise<void>>()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(submissionError)
  const index = { addDocuments } as unknown as Index

  await expect(
    retrieveCollectionFromFirestore(database, config, index)
  ).resolves.toBe(2)

  expect(logs.importProgress).toHaveBeenNthCalledWith(2, 2, 2)
  expect(logs.importProgress).toHaveBeenCalledTimes(2)
  expect(logs.error).toHaveBeenCalledWith(submissionError)
  expect(logs.importData).toHaveBeenCalledWith(2, 2)
})
