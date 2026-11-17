<template lang="pug">
ShowcaseViewer
	template(#showcase)
		KGrid(direction="column")
			KPanel
				template(#header) Hierarchical Key Architecture (Multi-User Multi-Tenant)
				p
					| In multi-user enterprise systems (such as GDPR-compliant SaaS platforms), data cannot be tied to a single user's credentials. 
					| Katlux implements #[strong Envelope Encryption] with a two-tier key hierarchy:
				ul
					li
						strong Account Data Encryption Key (ADEK): 
						| A high-entropy 256-bit symmetric AES key generated per Account/Tenant. Table rows and fields are encrypted with the ADEK. The ADEK is never stored in plaintext in the database.
					li
						strong User Key Encryption Keys (KEK): 
						| Each authorized user possesses an asymmetric key pair (RSA-OAEP or ECDH). The Account ADEK is wrapped (encrypted) individually for each authorized user.
					li
						strong Cross-User Collaboration: 
						| User A inserts medical/financial records encrypted with the ADEK. User B unwraps the ADEK using their own private key, enabling instant viewing and editing under the same Account. Unauthorized users cannot unwrap the ADEK or read the data.

			KPanel
				template(#header) Live Multi-User Lifecycle Simulation
				KGrid(direction="column")
					KGrid(align="center")
						KButton(@click="runMultiUserSimulation" type="primary" :disabled="simulating") Run Multi-User Lifecycle Demo

					KPanel(v-if="simLog.length > 0")
						template(#header) Execution Trace
						pre.envelope-display {{ simLog.join('\n') }}

					KGrid(:columns="2" v-if="simInsertedRecord")
						KPanel
							template(#header) Database State (Wire / Storage)
							pre.envelope-display {{ JSON.stringify(simInsertedRecord, null, 2) }}
						KPanel
							template(#header) User B's Decrypted View
							pre.envelope-display {{ JSON.stringify(simDecryptedRecord, null, 2) }}

	template(#code)
		p.code-note
			| Multi-user envelope encryption workflow using 
			NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
			|  and 
			NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
			| :
		CodeBlock
			pre.
				import { CKeyManager, CWebCryptoEncryptionProvider } from '@katlux/providers'

				// 1. Account Creation: Generate high-entropy Account Data Encryption Key (ADEK)
				const adek = await CKeyManager.generateAccountDataKey()

				// 2. Wrap ADEK for each authorized user's public key
				const userAPair = await CKeyManager.generateRSAKeyPair(2048)
				const userBPair = await CKeyManager.generateRSAKeyPair(2048)

				const wrappedForUserA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
				const wrappedForUserB = await CKeyManager.wrapAccountKeyForUser(adek, userBPair.publicKey)

				// 3. User A inserts customer record encrypted with ADEK (pure whitelist fields)
				const providerA = new CWebCryptoEncryptionProvider(adek)
				const encryptedRecord = await providerA.encrypt(
				    { id: 101, name: 'Alice Enterprise', ssn: '999-00-1234', revenue: 5000000 },
				    { fields: ['ssn', 'revenue'] }
				)

				// 4. User B logs in, unwraps ADEK using their own private key
				const userB_ADEK = await CKeyManager.unwrapAccountKeyForUser(wrappedForUserB, userBPair.privateKey)
				const providerB = new CWebCryptoEncryptionProvider(userB_ADEK)

				// 5. User B decrypts record seamlessly
				const decryptedRecord = await providerB.decrypt(encryptedRecord, { fields: ['ssn', 'revenue'] })
				// Result: ssn and revenue restored with 100% fidelity; id remains queryable plaintext
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CKeyManager, CWebCryptoEncryptionProvider } from '@katlux/providers'

const simulating = ref(false)
const simLog = ref<string[]>([])
const simInsertedRecord = ref<Record<string, unknown> | null>(null)
const simDecryptedRecord = ref<Record<string, unknown> | null>(null)

const runMultiUserSimulation = async () => {
	simulating.value = true
	simLog.value = []
	simInsertedRecord.value = null
	simDecryptedRecord.value = null

	try {
		simLog.value.push('1. [Account Admin] Generating 256-bit AES-GCM Account Data Encryption Key (ADEK)...')
		const adek = await CKeyManager.generateAccountDataKey()

		simLog.value.push('2. [Identity Service] Generating RSA-2048 Key Pairs for User A (Alice, Admin) and User B (Bob, Member)...')
		const userAPair = await CKeyManager.generateRSAKeyPair(2048)
		const userBPair = await CKeyManager.generateRSAKeyPair(2048)
		const userCPair = await CKeyManager.generateRSAKeyPair(2048)

		simLog.value.push('3. [Key Management] Wrapping Account ADEK with User A and User B public keys...')
		const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
		const wrappedB = await CKeyManager.wrapAccountKeyForUser(adek, userBPair.publicKey)
		simLog.value.push(`   - Wrapped for User A: ${wrappedA.slice(0, 28)}...`)
		simLog.value.push(`   - Wrapped for User B: ${wrappedB.slice(0, 28)}...`)

		simLog.value.push('4. [User A Session] Alice inserts patient medical record with encrypted fields ["diagnosis", "treatment"]...')
		const aliceCipher = new CWebCryptoEncryptionProvider(adek)
		const record = {
			id: 'REC-901',
			patientName: 'Jane Doe',
			diagnosis: 'Type 2 Diabetes Mellitus',
			treatment: 'Metformin 500mg BID',
			hospital: 'St. Jude Medical Center'
		}
		const encrypted = await aliceCipher.encrypt(record, { fields: ['diagnosis', 'treatment'] })
		simInsertedRecord.value = encrypted
		simLog.value.push('   - Record encrypted. In database: diagnosis & treatment are ciphertext envelopes; id, patientName, hospital remain queryable plaintext.')

		simLog.value.push('5. [User B Session] Bob logs in, unwraps Account ADEK with his private key...')
		const bobADEK = await CKeyManager.unwrapAccountKeyForUser(wrappedB, userBPair.privateKey)
		const bobCipher = new CWebCryptoEncryptionProvider(bobADEK)
		const decrypted = await bobCipher.decrypt(encrypted, { fields: ['diagnosis', 'treatment'] })
		simDecryptedRecord.value = decrypted
		simLog.value.push('   - Bob successfully decrypted the record!')

		simLog.value.push('6. [Unauthorized Check] User C (Charlie) attempts to unwrap User B\'s wrapped ADEK with Charlie\'s private key...')
		try {
			await CKeyManager.unwrapAccountKeyForUser(wrappedB, userCPair.privateKey)
			simLog.value.push('   - CRITICAL ERROR: Charlie unwrapped the key!')
		} catch (err: unknown) {
			simLog.value.push(`   - [ACCESS DENIED] Decryption rejected: ${(err as Error).message}`)
		}
		simLog.value.push('✔ Multi-user envelope encryption lifecycle completed successfully!')
	} catch (err: unknown) {
		simLog.value.push(`Error: ${(err as Error).message}`)
	} finally {
		simulating.value = false
	}
}
</script>

