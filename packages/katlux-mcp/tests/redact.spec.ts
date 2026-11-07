import { describe, it, expect } from 'vitest'
import { redactProviderOptions, identifiersOnly, isSensitiveKey, redactCommentMessage } from '../src/introspection/redact.js'

describe('redaction utilities (src/introspection/redact.ts)', () => {
	describe('isSensitiveKey', () => {
		it('identifies exact sensitive keys regardless of casing', () => {
			expect(isSensitiveKey('key')).toBe(true)
			expect(isSensitiveKey('KEY')).toBe(true)
			expect(isSensitiveKey('passphrase')).toBe(true)
			expect(isSensitiveKey('PassPhrase')).toBe(true)
			expect(isSensitiveKey('secret')).toBe(true)
			expect(isSensitiveKey('SECRET')).toBe(true)
			expect(isSensitiveKey('token')).toBe(true)
			expect(isSensitiveKey('password')).toBe(true)
			expect(isSensitiveKey('apiKey')).toBe(true)
			expect(isSensitiveKey('API_KEY')).toBe(true)
			expect(isSensitiveKey('privateKey')).toBe(true)
			expect(isSensitiveKey('private_key')).toBe(true)
			expect(isSensitiveKey('encryptionKey')).toBe(true)
		})

		it('preserves non-secret identifier/data keys', () => {
			expect(isSensitiveKey('idKey')).toBe(false)
			expect(isSensitiveKey('foreignKey')).toBe(false)
			expect(isSensitiveKey('sortKey')).toBe(false)
			expect(isSensitiveKey('groupKey')).toBe(false)
			expect(isSensitiveKey('partitionKey')).toBe(false)
			expect(isSensitiveKey('pageSize')).toBe(false)
			expect(isSensitiveKey('apiUrl')).toBe(false)
			expect(isSensitiveKey('name')).toBe(false)
		})
	})

	describe('redactProviderOptions', () => {
		it('redacts top-level sensitive fields while leaving safe fields intact', () => {
			const input = {
				apiKey: 'sk-12345',
				apiUrl: '/api/v1/orders',
				pageSize: 25,
				secret: 'super-secret'
			}
			const result = redactProviderOptions(input)

			expect(result).toEqual({
				apiKey: '<redacted>',
				apiUrl: '/api/v1/orders',
				pageSize: 25,
				secret: '<redacted>'
			})
			// Verify input was not mutated
			expect(input.apiKey).toBe('sk-12345')
		})

		it('redacts nested configuration objects and preserves idKey', () => {
			const input = {
				pageSize: 25,
				idKey: 'orderId',
				encryption: {
					key: 'AES-256-GCM-SECRET',
					salt: 'random-salt',
					algorithm: 'aes-256-gcm'
				}
			}
			const result = redactProviderOptions(input)

			expect(result).toEqual({
				pageSize: 25,
				idKey: 'orderId',
				encryption: {
					key: '<redacted>',
					salt: 'random-salt',
					algorithm: 'aes-256-gcm'
				}
			})
		})

		it('redacts arrays of provider options and credentials', () => {
			const input = [
				{ name: 'primary', token: 'bearer-token-123' },
				{ name: 'secondary', passphrase: 'mypassword', idKey: 'uuid' }
			]
			const result = redactProviderOptions(input)

			expect(result).toEqual([
				{ name: 'primary', token: '<redacted>' },
				{ name: 'secondary', passphrase: '<redacted>', idKey: 'uuid' }
			])
		})

		it('handles primitives, null, and undefined cleanly', () => {
			expect(redactProviderOptions(null)).toBeNull()
			expect(redactProviderOptions(undefined)).toBeUndefined()
			expect(redactProviderOptions('string')).toBe('string')
			expect(redactProviderOptions(42)).toBe(42)
		})
	})

	describe('identifiersOnly (SQL stripping)', () => {
		it('strips single-line comments (-- ...)', () => {
			const sql = `
				-- This is a comment containing secret passwords
				SELECT id, name FROM users; -- Another comment
			`
			const result = identifiersOnly(sql)
			expect(result).not.toContain('passwords')
			expect(result).toContain('SELECT id, name FROM users;')
		})

		it('strips multi-line block comments (/* ... */)', () => {
			const sql = `
				/*
				 * Admin credentials:
				 * root:password123
				 */
				CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(100));
			`
			const result = identifiersOnly(sql)
			expect(result).not.toContain('password123')
			expect(result).toContain('CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(100));')
		})

		it('strips string literals and escaped quotes', () => {
			const sql = "SELECT * FROM customers WHERE email = 'john.doe@example.com' AND notes = 'it''s secret';"
			const result = identifiersOnly(sql)

			expect(result).not.toContain('john.doe@example.com')
			expect(result).not.toContain("it''s secret")
			expect(result).toContain('SELECT * FROM customers WHERE email = ? AND notes = ?;')
		})

		it('strips dollar-quoted strings in PostgreSQL queries', () => {
			const sql = 'INSERT INTO logs (data) VALUES ($$secret sensitive payload$$);'
			const result = identifiersOnly(sql)

			expect(result).not.toContain('secret sensitive payload')
			expect(result).toContain('VALUES (?)')
		})

		it('replaces all literals inside VALUES (...) with placeholders', () => {
			const sql = "INSERT INTO users (id, name, age, active) VALUES (1, 'Alice', 28.5, true);"
			const result = identifiersOnly(sql)

			expect(result).not.toContain('Alice')
			expect(result).not.toContain('28.5')
			expect(result).toContain('VALUES (?, ?, ?, ?);')
		})

		it('handles multi-line SQL statement and preserves table and column identifiers', () => {
			const sql = `
				-- Migration: create orders table
				CREATE TABLE orders (
					order_id VARCHAR(36) PRIMARY KEY,
					customer_id VARCHAR(36) NOT NULL,
					total_amount NUMERIC(10, 2) NOT NULL,
					status VARCHAR(20) DEFAULT 'pending'
				);
				INSERT INTO orders (order_id, customer_id, total_amount, status)
				VALUES ('ord-1', 'cust-9', 99.95, 'paid');
			`
			const result = identifiersOnly(sql)

			expect(result).toContain('CREATE TABLE orders')
			expect(result).toContain('order_id VARCHAR(36) PRIMARY KEY')
			expect(result).toContain('customer_id VARCHAR(36) NOT NULL')
			expect(result).toContain('total_amount NUMERIC(10, 2) NOT NULL')
			expect(result).not.toContain('ord-1')
			expect(result).not.toContain('cust-9')
			expect(result).not.toContain('99.95')
			expect(result).not.toContain('paid')
			expect(result).toContain('VALUES (?, ?, ?, ?);')
		})
	})

	describe('redactCommentMessage', () => {
		it('preserves clean prose and code comments', () => {
			const clean = 'Remove manual store hydration cast once pinia is updated'
			expect(redactCommentMessage(clean)).toBe(clean)
			const clean2 = 'Replace custom filter with KDatePicker range mode'
			expect(redactCommentMessage(clean2)).toBe(clean2)
		})

		it('redacts sensitive key assignments with = or :', () => {
			expect(redactCommentMessage('Workaround with secret=supersecret123 to authenticate')).toBe('Workaround with secret=<redacted> to authenticate')
			expect(redactCommentMessage('Temporary token: "ghp_1234567890abcdef1234"')).toBe('Temporary token: <redacted>')
			expect(redactCommentMessage('Use apiKey = "sk-abcdef1234567890" for now')).toBe('Use apiKey = <redacted> for now')
			expect(redactCommentMessage('Override password: myPassword123')).toBe('Override password: <redacted>')
		})

		it('redacts Bearer tokens and known token prefixes', () => {
			expect(redactCommentMessage('Header with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')).toBe('Header with Bearer <redacted>')
			expect(redactCommentMessage('Hardcoded sk-1234567890abcdef123456 in test')).toBe('Hardcoded <redacted> in test')
		})

		it('preserves non-sensitive keys like idKey and partitionKey', () => {
			const msg = 'Check if idKey=orderId is properly passed'
			expect(redactCommentMessage(msg)).toBe(msg)
		})
	})
})

