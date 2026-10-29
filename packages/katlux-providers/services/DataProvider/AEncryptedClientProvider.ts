import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataProviderOptions, IProviderEncryptionOptions, TKeyProvider } from '../types'
import {
	clearCachedCipherProvider,
	decryptPageRows,
	encryptRows,
	encryptRowsChunked,
	getCipherProvider,
	buildEncryptionContext,
	type ISetDataChunkedOptions
} from './encryptionHelpers'
import { CSearchIndex } from '../EncryptionProvider/CSearchIndex'

export abstract class AEncryptedClientProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	encryption?: IProviderEncryptionOptions
	protected _searchIndex?: CSearchIndex

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
			this._initSearchIndex()
			this._warmupKeyAsync()
		}
	}

	get isEncryptionEnabled(): boolean {
		return Boolean(this.encryption?.enabled)
	}

	get searchIndex(): CSearchIndex | undefined {
		return this._searchIndex
	}

	private _warmupKeyAsync(): void {
		if (this.encryption?.enabled) {
			const cipher = getCipherProvider(this.encryption)
			if (cipher && typeof cipher.warmupKey === 'function') {
				const ctx = buildEncryptionContext(this.encryption, undefined, this.idKey)
				cipher.warmupKey(ctx).catch(() => {})
			}
		}
	}

	protected _initSearchIndex(): void {
		if (this.encryption?.enabled && this.encryption.searchIndex) {
			if (!this.encryption.hmacKey) {
				throw new Error('[AEncryptedClientProvider] ERR_BIDX_MISSING_HMAC_KEY: searchIndex requires a dedicated hmacKey to be configured.')
			}
			const keyMaterial = this.encryption.hmacKey
			if (keyMaterial && !(typeof keyMaterial === 'object' && keyMaterial !== null && 'publicKey' in keyMaterial)) {
				this._searchIndex = new CSearchIndex(
					keyMaterial as TKeyProvider,
					this.encryption.fields || [],
					{ minSearchLength: this.encryption.minSearchLength ?? 3 }
				)
			}
		} else {
			this._searchIndex = undefined
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = encryption
		this._initSearchIndex()
		this._warmupKeyAsync()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this._searchIndex = undefined
	}

	protected async encryptRows(rows: TRow[]): Promise<TRow[]> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			return rows
		}
		const plainMap = new Map<any, Record<string, any>>()
		if (this._searchIndex) {
			for (const r of rows) {
				const plainFields: Record<string, any> = {}
				const allKeys = new Set([...Object.keys(r as any || {}), ...(this.encryption?.fields || [])])
				for (const f of allKeys) {
					plainFields[f] = (r as any)[f]
				}
				plainMap.set(r, plainFields)
			}
		}
		const url = (this as any).apiUrl || undefined
		const encryptedRows = await encryptRows(rows, this.encryption, url, this.idKey)
		// encryptRows preserves 1-to-1 input array ordering; index i in encryptedRows corresponds to rows[i]
		if (this._searchIndex) {
			await Promise.all(encryptedRows.map((encRow, i) => {
				const plain = plainMap.get(rows[i])
				return this._searchIndex!.indexRow(encRow, plain)
			}))
		}
		return encryptedRows
	}

	protected async encryptRowsChunked(rows: TRow[], options?: ISetDataChunkedOptions): Promise<TRow[]> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			options?.onProgress?.({ processed: rows ? rows.length : 0, total: rows ? rows.length : 0, percent: 100 })
			return rows
		}

		const indexChunk = this._searchIndex
			? async (chunkPlain: TRow[], chunkEncrypted: TRow[]) => {
				const plainMap = new Map<any, Record<string, any>>()
				for (const r of chunkPlain) {
					const plainFields: Record<string, any> = {}
					for (const f of this.encryption?.fields || Object.keys(r as any)) {
						plainFields[f] = (r as any)[f]
					}
					plainMap.set(r, plainFields)
				}
				await Promise.all(chunkEncrypted.map((encRow, idx) => {
					const plain = plainMap.get(chunkPlain[idx])
					return this._searchIndex!.indexRow(encRow, plain)
				}))
			}
			: undefined

		return await encryptRowsChunked(rows, this.encryption!, options, undefined, this.idKey, indexChunk)
	}

	/**
	 * Indexes pre-encrypted rows by performing a transient in-memory decryption pass
	 * on search fields to populate CSearchIndex without mutating underlying encrypted records in allData.
	 */
	async indexPreEncryptedRows(rows: TRow[]): Promise<void> {
		if (!this.isEncryptionEnabled || !this._searchIndex || !rows || rows.length === 0) {
			return
		}
		const cipher = getCipherProvider(this.encryption)
		if (!cipher) return

		const ctx = buildEncryptionContext(this.encryption, (this as any).apiUrl, this.idKey)
		let decryptedRows: any[] = []
		try {
			const decResult = await cipher.decrypt(rows, ctx)
			decryptedRows = Array.isArray(decResult) ? decResult : [decResult]
		} catch (err) {
			console.warn('[Katlux Providers] indexPreEncryptedRows: Decryption failed during search index build', err)
			return
		}

		await Promise.all(rows.map((row, idx) => {
			const decRow = decryptedRows[idx]
			const plainFields: Record<string, any> = {}
			for (const f of this.encryption?.fields || Object.keys(decRow || {})) {
				if (decRow && decRow[f] !== undefined) {
					plainFields[f] = decRow[f]
				}
			}
			return this._searchIndex!.indexRow(row, plainFields)
		}))
	}

	async decryptRows(rows: TRow[]): Promise<{ rows: TRow[]; decrypted: boolean }> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			return { rows, decrypted: false }
		}
		const url = (this as any).apiUrl || undefined
		return await decryptPageRows(rows, this.encryption, url, this.idKey)
	}

	abstract setData(data: TRow[]): Promise<void> | void

	async setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void> {
		const ret = this.setData(data)
		if (ret instanceof Promise) await ret
		options?.onProgress?.({
			processed: data ? data.length : 0,
			total: data ? data.length : 0,
			percent: 100
		})
	}
}
