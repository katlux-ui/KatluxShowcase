import { describe, it, expect } from 'vitest'
import {
	redactProviderOptions,
	identifiersOnly,
	isSensitiveKey,
	redactCommentMessage,
	redactSourceSecrets
} from '../src/introspection/redact.js'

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

	describe('redactSourceSecrets (BUG-077)', () => {
		it('redacts passwords in database and broker connection URIs while preserving structure', () => {
			const input = [
				'const dbUrl = "postgres://admin:SuperSecret123@db.prod.com/app"',
				'const prismaUrl = "postgresql://prisma:PrismaPass!9@localhost:5432/mydb?schema=public"',
				"const mysqlUrl = 'mysql://root:MysqlPwd42@10.0.0.2:3306/orders'",
				'const mongoUrl = "mongodb+srv://appuser:MongoPass99@cluster0.xyz.mongodb.net/prod"',
				'const redisUrl = "redis://:RedisPass77@cache.internal:6379/0"',
				'const amqpUrl = "amqp://guest:GuestPass@mq.internal:5672/"'
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).toContain('postgres://admin:<redacted>@db.prod.com/app')
			expect(result).toContain('postgresql://prisma:<redacted>@localhost:5432/mydb?schema=public')
			expect(result).toContain('mysql://root:<redacted>@10.0.0.2:3306/orders')
			expect(result).toContain('mongodb+srv://appuser:<redacted>@cluster0.xyz.mongodb.net/prod')
			expect(result).toContain('redis://:<redacted>@cache.internal:6379/0')
			expect(result).toContain('amqp://guest:<redacted>@mq.internal:5672/')
			expect(result).not.toContain('SuperSecret123')
			expect(result).not.toContain('PrismaPass!9')
			expect(result).not.toContain('MysqlPwd42')
			expect(result).not.toContain('MongoPass99')
			expect(result).not.toContain('RedisPass77')
			expect(result).not.toContain('GuestPass')
		})

		it('redacts Authorization Bearer tokens and quoted header secrets', () => {
			const input = [
				"const hdrs = { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig+1/2==' }",
				"const apiHdr = { 'x-api-key': 'my-secret-header-value' }",
				'const basicHdr = { Authorization: "Basic dXNlcjpwYXNzd29yZA==" }'
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).toContain("Authorization: 'Bearer <redacted>'")
			expect(result).toContain("'x-api-key': '<redacted>'")
			expect(result).toContain('Authorization: "<redacted>"')
			expect(result).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')
			expect(result).not.toContain('my-secret-header-value')
			expect(result).not.toContain('dXNlcjpwYXNzd29yZA==')
		})

		it('redacts single-line and multi-line private key blocks while preserving line count', () => {
			const input = [
				'const before = 1',
				'const pem = `-----BEGIN RSA PRIVATE KEY-----',
				'MIIEowIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF8PbnGy0AHB7M',
				'567890abcdefSecretKeyMaterial1234567890',
				'-----END RSA PRIVATE KEY-----`',
				'const single = "-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBgkqhkiG\\n-----END PRIVATE KEY-----"',
				'const after = 2'
			].join('\n')

			const result = redactSourceSecrets(input)
			const lines = result.split('\n')

			expect(lines).toHaveLength(input.split('\n').length)
			expect(lines[0]).toBe('const before = 1')
			expect(lines[6]).toBe('const after = 2')
			expect(result).not.toContain('MIIEowIBAAKCAQEA')
			expect(result).not.toContain('SecretKeyMaterial')
			expect(result).not.toContain('MIIEvQIBADANBgkqhkiG')
			expect(lines[2]).toBe('<redacted>')
			expect(lines[3]).toBe('<redacted>')
		})

		it('redacts known API key prefixes and generic high-entropy quoted literals', () => {
			const input = [
				'const aws = "AKIAIOSFODNN7EXAMPLE"',
				'const gh = "ghp_1234567890abcdefghijklmnopqrstuvwxyz"',
				'const stripe = "sk_live_51ABCdef1234567890"',
				'const google = "AIzaSyDaGmWKa4JsXZ-HjGw7ISLn_3namBGew1x"',
				'const neutral = "xK9mP2qR7vN4wZ8cB3yH6fJ1aS5dG0hL9"'
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).not.toContain('AKIAIOSFODNN7EXAMPLE')
			expect(result).not.toContain('ghp_1234567890')
			expect(result).not.toContain('sk_live_51ABC')
			expect(result).not.toContain('AIzaSyDaGmWKa4')
			expect(result).not.toContain('xK9mP2qR7vN4wZ8cB3yH6fJ1aS5dG0hL9')
		})

		it('redacts single-quoted secret values including values containing other quotes', () => {
			const input = [
				"const apiSecret = 'single-quoted-secret-123'",
				"const dbPassword = 'p@ss\"with\\'quotes'",
				"const slackWebhook = 'https://hooks.slack.com/services/T0000/B0000/SecretToken123'",
				"const commentMsg = \"Use dbPassword = 'single-comment-secret' temporarily\""
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).toContain("apiSecret = '<redacted>'")
			expect(result).toContain("dbPassword = '<redacted>'")
			expect(result).toContain("slackWebhook = 'https://hooks.slack.com/services/<redacted>'")
			expect(result).not.toContain('single-quoted-secret-123')
			expect(result).not.toContain('with\\\'quotes')
			expect(result).not.toContain('SecretToken123')
			expect(redactCommentMessage("Use dbPassword = 'single-comment-secret' temporarily")).toBe(
				'Use dbPassword = <redacted> temporarily'
			)
		})

		it('redacts Password=...; and Pwd=...; connection-string segments while preserving JS variable assignments', () => {
			const input = [
				'const sqlConn = "Server=tcp:db.prod.local,1433;Database=app;User Id=admin;Password=ConnSecret!42;Encrypt=true;"',
				"const pgConn = 'Host=localhost;Password=PgConnSecret99;Database=orders'",
				'const azConn = "DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=AbCdEf123456==;EndpointSuffix=core.windows.net"',
				'const dynConn = `Server=db;Password=${dbPass};`',
				'const password = req.body.password;'
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).toContain('Server=tcp:db.prod.local,1433;Database=app;User Id=admin;Password=<redacted>;Encrypt=true;')
			expect(result).toContain('Host=localhost;Password=<redacted>;Database=orders')
			expect(result).toContain('AccountName=acct;AccountKey=<redacted>;EndpointSuffix=core.windows.net')
			expect(result).toContain('`Server=db;Password=${dbPass};`')
			expect(result).toContain('const password = req.body.password;')
			expect(result).not.toContain('ConnSecret!42')
			expect(result).not.toContain('PgConnSecret99')
			expect(result).not.toContain('AbCdEf123456==')
		})

		it('redacts Slack, Discord, Teams, Zapier, Telegram, and generic token webhook URLs while preserving benign API URLs', () => {
			const input = [
				"await fetch('https://hooks.slack.com/services/T11111/B22222/SecretSlackToken')",
				'await axios.post("https://discord.com/api/webhooks/9876543210/SecretDiscordToken123", {})',
				'const teams = "https://outlook.office.com/webhook/abc-123/IncomingWebhook/secret-part"',
				'const zap = "https://hooks.zapier.com/hooks/catch/12345/abcdef/"',
				'const tg = "https://api.telegram.org/bot123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11/sendMessage"',
				'const custom = "https://notify.example.com/webhooks/whsec_1234567890abcdef1234"',
				'const safeEndpoint = "https://example.com/api/webhooks/stripe"',
				'const dynHook = `https://hooks.slack.com/services/${slackPath}`'
			].join('\n')

			const result = redactSourceSecrets(input)

			expect(result).toContain("fetch('https://hooks.slack.com/services/<redacted>')")
			expect(result).toContain('axios.post("https://discord.com/api/webhooks/9876543210/<redacted>"')
			expect(result).toContain('https://outlook.office.com/webhook/<redacted>')
			expect(result).toContain('https://hooks.zapier.com/hooks/catch/<redacted>')
			expect(result).toContain('https://api.telegram.org/bot<redacted>')
			expect(result).toContain('https://notify.example.com/webhooks/<redacted>')
			expect(result).toContain('https://example.com/api/webhooks/stripe')
			expect(result).toContain('`https://hooks.slack.com/services/${slackPath}`')
			expect(result).not.toContain('SecretSlackToken')
			expect(result).not.toContain('SecretDiscordToken123')
			expect(result).not.toContain('whsec_1234567890abcdef1234')

			expect(
				redactCommentMessage('Alerts go to https://hooks.slack.com/services/T111/B222/SecretSlackComment')
			).toBe('Alerts go to https://hooks.slack.com/services/<redacted>')
		})

		it('preserves non-secret identifiers, URLs without passwords, template interpolations, and Vue :key', () => {
			const input = [
				"const opts = { idKey: 'orderId', foreignKey: 'userId', apiUrl: '/api/v1/orders' }",
				'const safeDb = "postgres://db.prod.com:5432/app"',
				'const dynBearer = `Bearer ${accessToken}`',
				'const dynDb = `postgres://${dbUser}:${dbPass}@db.prod.com/app`',
				'const comp = "CAPIFlatServerDataProvider"',
				'const uuid = "550e8400-e29b-41d4-a716-446655440000"',
				'<div v-for="item in items" :key="item.id">{{ item.name }}</div>'
			].join('\n')

			const result = redactSourceSecrets(input)
			expect(result).toBe(input)
		})
	})
})

