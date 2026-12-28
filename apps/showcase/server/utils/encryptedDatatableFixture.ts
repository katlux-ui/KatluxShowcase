import {
	CSearchIndex,
	CWebCryptoEncryptionProvider,
	type TDataRow
} from '@katlux/providers'
import { getDemoHmacKey, getDemoServerPassphrase } from './demoCrypto'

const FIRST_NAMES = [
	'Alexander', 'Elena', 'Sophia', 'Liam', 'Marcus', 'Aria', 'Julian', 'Isabella',
	'Gabriel', 'Nora', 'Darius', 'Chloe', 'Adrian', 'Zoe', 'Lucas', 'Maya',
	'Viktor', 'Amara', 'Sebastian', 'Leila', 'Roman', 'Freya', 'Kaelen', 'Sienna',
	'Elias', 'Mira', 'Damian', 'Naomi', 'Cassian', 'Talia', 'Tobias', 'Camila',
	'Soren', 'Alina', 'Felix', 'Rowan', 'Dominic', 'Giselle', 'Orion', 'Valerie'
]

const LAST_NAMES = [
	'Vance', 'Sterling', 'Blackwood', 'Chen', 'O\'Connor', 'Moreau', 'Hawthorne', 'Rostova',
	'Kovacs', 'Mercer', 'Nakamura', 'Sinclair', 'Winter', 'Alvarez', 'Lindqvist', 'De Vries',
	'Ashford', 'Serrano', 'Castillo', 'Vargas', 'Holt', 'Cross', 'Barrett', 'Donovan',
	'Kaufman', 'Solomon', 'Novak', 'Reyes', 'Monroe', 'Holloway', 'Sloan', 'Carver'
]

const ROLES = [
	'Chief Information Security Officer',
	'Principal Security Architect',
	'Lead Cryptographic Engineer',
	'Senior DevSecOps Specialist',
	'Threat Intelligence Researcher',
	'Cloud Compliance Officer',
	'Penetration Tester',
	'Incident Response Lead',
	'Security Operations Analyst',
	'Zero-Trust Systems Engineer'
]

const DEPARTMENTS = [
	'Information Security',
	'Cryptographic Engineering',
	'Cloud Infrastructure',
	'Governance & Risk',
	'Threat Defense'
]

const STATUSES = ['Active', 'Active', 'Active', 'Remote', 'Remote', 'On Leave']

let _cachedFixtureKey: string | null = null
let _cachedRowsPromise: Promise<TDataRow[]> | null = null

async function buildEncryptedDemoRows(
	passphrase: string,
	hmacKey: string,
	count: number = 100
): Promise<TDataRow[]> {
	const cipher = new CWebCryptoEncryptionProvider(passphrase, {
		kdf: 'pbkdf2',
		kdfIterations: 100_000
	})
	const searchIndex = new CSearchIndex(hmacKey, ['name', 'email'], {
		kdfIterations: 100_000
	})

	const rows: TDataRow[] = []
	for (let i = 1; i <= count; i++) {
		const firstName = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length]
		const lastName = LAST_NAMES[(i * 11 + 5) % LAST_NAMES.length]
		const name = `${firstName} ${lastName}`
		const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@cybersec.corp`
		const role = ROLES[(i * 3 + 1) % ROLES.length]
		const department = DEPARTMENTS[(i * 2) % DEPARTMENTS.length]
		const salaryNum = 120000 + ((i * 3821) % 95000)
		const salary = `$${salaryNum.toLocaleString('en-US')}`
		const status = STATUSES[(i * 5) % STATUSES.length]

		const [encName, encEmail, encSalary, nameBidx, nameTrigrams, emailBidx, emailTrigrams] =
			await Promise.all([
				cipher.encryptField(name, { recordId: i, fieldName: 'name' }),
				cipher.encryptField(email, { recordId: i, fieldName: 'email' }),
				cipher.encryptField(salary, { recordId: i, fieldName: 'salary' }),
				searchIndex.computeBlindIndex(name, 'name'),
				searchIndex.computeTrigramTokens(name, 'name'),
				searchIndex.computeBlindIndex(email, 'email'),
				searchIndex.computeTrigramTokens(email, 'email')
			])

		rows.push({
			id: i,
			name: encName,
			email: encEmail,
			role,
			department,
			salary: encSalary,
			status,
			name_bidx: nameBidx,
			name_trigrams: Array.from(nameTrigrams),
			email_bidx: emailBidx,
			email_trigrams: Array.from(emailTrigrams)
		})
	}

	return rows
}

/**
 * Returns the cached 100-row synthetic encrypted dataset encrypted and blind-indexed
 * against the active runtime sandbox keys (`DEMO_SERVER_PASSPHRASE` and `DEMO_HMAC_KEY`).
 * Plaintext records are never exported or retained after fixture initialization.
 */
export function getStaticEncryptedRows(): Promise<TDataRow[]> {
	const passphrase = getDemoServerPassphrase()
	const hmacKey = getDemoHmacKey()
	const cacheKey = `${passphrase}:${hmacKey}`
	if (!_cachedRowsPromise || _cachedFixtureKey !== cacheKey) {
		_cachedFixtureKey = cacheKey
		_cachedRowsPromise = buildEncryptedDemoRows(passphrase, hmacKey, 100)
	}
	return _cachedRowsPromise
}
