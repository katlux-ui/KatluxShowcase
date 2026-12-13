/**
 * Pug template tokenizer for vue-eslint-parser (`<template lang="pug">`).
 *
 * Adapted from `vue-eslint-parser-template-tokenizer-pug` (ISC License)
 * with a fix for pipeless-text blocks (`pre.` / `pre(v-pre).`) so newlines
 * inside pipeless text do not block closing the host element on `end-pipeless-text`.
 */
import pugLexer from 'pug-lexer'

const { Lexer } = pugLexer

const DUMMY_PARENT = Object.freeze({})

const HTML_VOID_ELEMENT_TAGS = new Set([
	'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'
])

const LEXER_TOKEN_MAP = {
	tag: 'PugTag',
	':': 'PugBlockExpansion',
	'start-attributes': 'PugStartAttributes',
	'end-attributes': 'PugEndAttributes',
	attribute: 'PugAttribute',
	indent: 'PugIndent',
	outdent: 'PugOutdent',
	newline: 'PugNewline',
	eos: 'PugEndOfSource',
	id: 'PugId',
	class: 'PugClass',
	text: 'PugText',
	dot: 'PugDot',
	'start-pipeless-text': 'PugStartPipelessText',
	'end-pipeless-text': 'PugEndPipelessText',
	'start-pug-interpolation': 'PugStartTagInterpolation',
	'end-pug-interpolation': 'PugEndTagInterpolation',
	filter: 'PugFilter',
	code: 'PugCode',
	if: 'PugIf',
	else: 'PugElse',
	'else-if': 'PugElseIf',
	case: 'PugCase',
	when: 'PugWhen',
	each: 'PugEach',
	while: 'PugWhile',
	default: 'PugDefault',
	include: 'PugInclude',
	path: 'PugPath',
	extends: 'PugExtends',
	block: 'PugBlock',
	'interpolated-code': 'PugInterpolatedCode',
	mixin: 'PugMixin',
	call: 'PugCall',
	comment: 'HTMLComment'
}

export default class PugTokenizer {
	constructor(text, code, { startingLine, startingColumn }) {
		this.text = code
		this.expressionEnabled = true
		this.namespace = 'http://www.w3.org/1999/xhtml'
		const lexer = new Lexer(text, {
			filename: '',
			startingLine,
			startingColumn: startingColumn + 1
		})

		this.lineToOffset = []
		let lastOffset = 0
		for (const line of code.split('\n')) {
			this.lineToOffset.push(lastOffset)
			lastOffset += line.length + 1
		}
		this.tokens = []
		this.comments = []
		this.errors = []

		this.tokenBuffer = []
		this.tagStack = []
		this._nextIndex = 0
		this._tokens = []

		try {
			this._tokens = lexer.getTokens()
		} catch (error) {
			if (!error.code?.startsWith('PUG:')) throw error
			this.errors.push({
				code: error.code.slice(4),
				message: error.msg,
				index: this.lineToOffset[error.line - 1] + error.column - 1,
				lineNumber: error.line,
				column: error.column - 1
			})
		}
	}

	nextToken() {
		if (this.tokenBuffer.length) return this.tokenBuffer.shift()
		if (this.peek() === null) return

		while (this.tokenBuffer.length === 0) {
			if (!this.peek()) return
			switch (this.peek().type) {
				case 'eos': {
					const token = this.createTokenFromPugNode(this.next())
					this.closeAllTagsOnSameLevel(token)
					break
				}
				case 'id':
				case 'class':
				case 'tag': {
					return this.parseTag(this.peek().type === 'tag' ? null : 'div')
				}
				case 'text': {
					this.parseText()
					break
				}
				case 'newline':
				case 'end-pug-interpolation': {
					const token = this.recordToken(this.next())
					this.closeAllTagsOnSameLevel(token)
					if (token.type === 'PugNewline' && this.peek().type === 'text') {
						this.tagStack.unshift(this.createTokenFromPugNode(this.peek()))
					}
					this.tagStack.unshift([])
					break
				}
				case 'end-pipeless-text':
				case 'outdent': {
					const token = this.recordToken(this.next())
					const clearGuard = token.type === 'PugEndPipelessText'
					this.closeAllTagsOnSameLevel(token, { clearGuard })
					if (this.peek().type !== 'outdent') {
						this.closeAllTagsOnSameLevel(token, { clearGuard })
					}
					if (token.type === 'PugOutdent' && this.peek().type === 'text') {
						this.tagStack.unshift(this.createTokenFromPugNode(this.peek()))
					}
					this.tagStack.unshift([])
					break
				}
				case 'indent':
					this.recordToken(this.next())
					if (this.peek().type === 'text') {
						this.tagStack.unshift(this.createTokenFromPugNode(this.peek()))
					}
					this.tagStack.unshift([])
					break
				case 'start-pipeless-text':
					this.recordToken(this.next())
					this.tagStack.unshift({ guard: 'pipeless' })
					break
				case 'start-pug-interpolation':
					this.tagStack.unshift([])
					this.addTagToStack(this.recordToken(this.next()))
					break
				case 'filter': {
					this.recordToken(this.next())
					if (this.peek().type !== 'start-pipeless-text') {
						this.error('INVALID_TOKEN', 'unexpected token "' + this.peek().type + '" after filter', this.peek())
					}
					while (this.next().type !== 'end-pipeless-text');
					if (this.peek().type === 'outdent') {
						const token = this.recordToken(this.next())
						if (this.peek().type !== 'outdent') {
							this.closeAllTagsOnSameLevel(token)
						}
					}
					break
				}
				case 'comment': {
					const token = this.parseComment()
					this.comments.push(token)
					this.tagStack.unshift(token)
					break
				}
				case 'mixin':
				case 'call':
				case 'code':
				case 'if':
				case 'else':
				case 'else-if':
				case 'case':
				case 'when':
				case 'default':
				case 'each':
				case 'while':
				case 'include':
				case 'path':
				case 'extends':
				case 'block':
				case 'interpolated-code':
					this.skipIndentLevel()
					this.tagStack.unshift([])
					break
				default:
					this.error('INVALID_TOKEN', 'unexpected token "' + this.peek().type + '"', this.peek())
					return
			}
		}
		if (this.tokenBuffer.length) return this.tokenBuffer.shift()
	}

	next() {
		if (this._nextIndex >= this._tokens.length) return null
		return this._tokens[this._nextIndex++]
	}

	peek() {
		if (this._nextIndex >= this._tokens.length) return null
		return this._tokens[this._nextIndex]
	}

	expect(type) {
		if (this.peek().type === type) {
			return this.next()
		}
		this.error('INVALID_TOKEN', 'expected "' + type + '", but got "' + this.peek().type + '"', this.peek())
	}

	isEOS() {
		let token = this._tokens[this._nextIndex]
		let i = 0
		while (token && token.type !== 'eos') {
			if (token.type !== 'outdent') return false
			i++
			token = this._tokens[this._nextIndex + i]
		}
		return true
	}

	error(code, message, token) {
		this.errors.push({
			code,
			message,
			index: this.lineToOffset[token.loc.start.line - 1] + token.loc.start.column - 1,
			lineNumber: token.loc.start.line,
			column: token.loc.start.column - 1
		})
	}

	recordToken(token) {
		const transformedToken = this.createTokenFromPugNode(token)
		if (['newline', 'indent', 'outdent', 'end-pug-interpolation', 'end-pipeless-text'].includes(token.type)) {
			if (!this.isEOS()) {
				transformedToken.range[0] -= 1
			} else if (['outdent', 'end-pug-interpolation', 'end-pipeless-text'].includes(token.type) && this.text[transformedToken.range[0]] === '\n') {
				transformedToken.range[1] += 1
			}
			while (this.text[transformedToken.range[0] - 1] === '\n') {
				transformedToken.range[0] -= 1
			}
			transformedToken.loc.start = this.getLocFromOffset(transformedToken.range[0])
			transformedToken.loc.end = this.getLocFromOffset(transformedToken.range[1])
			transformedToken.value = this.text.substring(transformedToken.range[0], transformedToken.range[1])
		}
		this.tokens.push(transformedToken)
		return transformedToken
	}

	parseTag(tagName) {
		const token = this.recordToken(this.next())
		tagName = tagName || token.value
		const tag = {
			type: 'StartTag',
			name: tagName.toLowerCase(),
			rawName: tagName,
			selfClosing: HTML_VOID_ELEMENT_TAGS.has(tagName),
			attributes: [],
			range: token.range.slice(),
			loc: Object.assign({}, token.loc)
		}
		this.addTagToStack(tag)
		return this.fillTag(tag)
	}

	fillTag(tag) {
		let readingHeader = true
		while (readingHeader) {
			switch (this.peek().type) {
				case 'id':
				case 'class': {
					const token = this.recordToken(this.next())
					tag.loc.end = token.loc.end
					tag.range[1] = token.range[1]
					break
				}
				case 'start-attributes': {
					this.recordToken(this.next())
					while (this.peek().type === 'attribute') {
						const attrToken = this.next()
						if (!attrToken.name) continue
						tag.attributes.push(this.parseAttribute(attrToken))
						const tokenRange = this.getRangeFromPugLoc(attrToken.loc)
						if (this.text[tokenRange[1]] === ',') {
							this.tokens.push({
								type: 'PugAttributeSeparator',
								value: ',',
								range: [tokenRange[1], tokenRange[1] + 1],
								loc: {
									start: this.getLocFromOffset(tokenRange[1]),
									end: this.getLocFromOffset(tokenRange[1] + 1)
								}
							})
						}
					}
					const endToken = this.recordToken(this.expect('end-attributes'))
					tag.loc.end = endToken.loc.end
					tag.range[1] = endToken.range[1]
					break
				}
				default:
					readingHeader = false
					break
			}
		}

		switch (this.peek().type) {
			case 'dot':
			case ':':
				this.recordToken(this.next())
				if (!(this.tagStack[0] instanceof Array)) {
					this.tagStack[0] = [this.tagStack[0]]
				}
				break
			case 'slash':
				this.next()
				tag.selfClosing = true
				break
			case 'text':
			case 'interpolated-code':
			case 'newline':
			case 'indent':
			case 'outdent':
			case 'eos':
			case 'start-pipeless-text':
			case 'end-pug-interpolation':
				break
			default:
				this.error(
					'INVALID_TOKEN',
					'Unexpected token `' + this.peek().type + '` expected `text`, `interpolated-code`, `code`, `:`, `slash`, `newline` or `eos`',
					this.peek()
				)
		}
		return tag
	}

	parseAttribute(token) {
		const identifier = this.createTokenFromPugNode(
			token,
			'PugIdentifier',
			{ value: token.name },
			{
				start: {
					line: token.loc.start.line,
					column: token.loc.start.column
				},
				end: {
					line: token.loc.start.line,
					column: token.loc.start.column + token.name.length
				}
			}
		)

		const attribute = this.createTokenFromPugNode(token, 'VAttribute', {
			parent: DUMMY_PARENT,
			directive: false,
			value: null
		})

		attribute.key = {
			type: 'VIdentifier',
			parent: attribute,
			name: token.name,
			rawName: token.name,
			loc: identifier.loc,
			range: identifier.range
		}

		this.tokens.push(identifier)
		if (typeof token.val === 'string') {
			this.tokens.push(
				this.createTokenFromPugNode(
					token,
					'PugAssociation',
					{ value: '=' },
					{
						start: {
							line: token.loc.start.line,
							column: token.loc.start.column + token.name.length
						},
						end: {
							line: token.loc.start.line,
							column: token.loc.start.column + token.name.length + 1
						}
					}
				)
			)
			const value = token.val.replace(/^['"`](.*)['"`]$/s, '$1')
			const offset = !value
				? identifier.range[1] + 1 + !!token.val.match(/^['"`]/)?.length
				: this.text.indexOf(value, identifier.range[1])
			const { line, column } = this.getLocFromOffset(offset)
			const literal = this.createTokenFromPugNode(
				token,
				'PugLiteral',
				{ value },
				{
					start: {
						line,
						column: column + token.val.includes('\n')
					},
					end: token.loc.end
				}
			)
			this.tokens.push(literal)
			attribute.value = {
				type: 'VLiteral',
				parent: attribute,
				value,
				loc: literal.loc,
				range: literal.range
			}
		}
		return attribute
	}

	parseText() {
		const token = this.next()
		const mustacheTokens = this.findMustacheTokens(token)
		this.tokens.push(...mustacheTokens)
		let mustache = null
		for (const mToken of mustacheTokens) {
			if (mToken.type === 'VExpressionStart') {
				mustache = {
					type: 'Mustache',
					value: '',
					startToken: mToken,
					range: mToken.range.slice(),
					loc: Object.assign({}, mToken.loc)
				}
				continue
			} else if (mustache && mToken.type === 'VExpressionEnd') {
				mustache.endToken = mToken
				mustache.range[1] = mToken.range[1]
				mustache.loc.end = mToken.loc.end
				this.tokenBuffer.push(mustache)
				mustache = null
				continue
			}
			if (mustache) {
				mustache.value += mToken.value
				continue
			}
			this.tokenBuffer.push(Object.assign({}, mToken, { type: 'Text' }))
		}
	}

	findMustacheTokens(token) {
		const text = token.val
		const mustacheMatches = Array.from(text.matchAll(/{{(.*?)}}/g))
		if (mustacheMatches.length === 0) {
			return [this.createTokenFromPugNode(token, 'PugText', { value: text })]
		}
		const tokenRange = this.getRangeFromPugLoc(token.loc)
		const tokens = []
		let lastIndex = 0
		for (const match of mustacheMatches) {
			if (match.index > lastIndex) {
				tokens.push(
					this.createTokenFromPugNode(
						token,
						'PugText',
						{ value: text.slice(lastIndex, match.index) },
						{
							start: this.getLocFromOffset(tokenRange[0] + lastIndex),
							end: this.getLocFromOffset(tokenRange[0] + match.index)
						}
					)
				)
			}
			tokens.push(
				this.createTokenFromPugNode(
					token,
					'VExpressionStart',
					{ value: '{{' },
					{
						start: this.getLocFromOffset(tokenRange[0] + match.index + 1),
						end: this.getLocFromOffset(tokenRange[0] + match.index + 3)
					}
				)
			)

			tokens.push(
				this.createTokenFromPugNode(
					token,
					'PugText',
					{ value: match[1] },
					{
						start: this.getLocFromOffset(tokenRange[0] + match.index + 3),
						end: this.getLocFromOffset(tokenRange[0] + match.index + match[0].length - 1)
					}
				)
			)

			tokens.push(
				this.createTokenFromPugNode(
					token,
					'VExpressionEnd',
					{ value: '}}' },
					{
						start: this.getLocFromOffset(tokenRange[0] + match.index + match[0].length - 1),
						end: this.getLocFromOffset(tokenRange[0] + match.index + match[0].length + 1)
					}
				)
			)

			lastIndex = match.index + match[0].length
		}

		if (lastIndex < text.length) {
			tokens.push(
				this.createTokenFromPugNode(
					token,
					'PugText',
					{ value: text.slice(lastIndex, text.length) },
					{
						start: this.getLocFromOffset(tokenRange[0] + lastIndex),
						end: token.loc.end
					}
				)
			)
		}
		return tokens
	}

	parseComment() {
		const comment = this.next()
		if (this.peek()?.type === 'start-pipeless-text') {
			this.next()
			while (this.peek()?.type !== 'end-pipeless-text') {
				this.next()
			}
			const lastToken = this.next()
			comment.val += this.text.substring(
				this.getRangeFromPugLoc(comment.loc)[1],
				this.getRangeFromPugLoc(lastToken.loc)[1]
			)
			comment.loc.end = lastToken.loc.end
		}
		return this.createTokenFromPugNode(comment)
	}

	skipIndentLevel() {
		let indentLevel = 0
		while (true) {
			let token = this.next()
			if (!token || token.type === 'eos') return
			token = this.recordToken(token)
			if (token.type === 'PugIndent' || token.type === 'PugStartPipelessText') indentLevel++
			else if (token.type === 'PugOutdent' || token.type === 'PugEndPipelessText') {
				indentLevel--
				if (indentLevel <= 0) {
					if (this.tagStack[0] instanceof Array && this.tagStack[0].length > 0) {
						this.closeAllTagsOnSameLevel(token)
					}
					if (this.peek().type !== 'outdent') {
						this.closeAllTagsOnSameLevel(token)
					}
					break
				}
			} else if (token.type === 'PugNewline') {
				if (indentLevel <= 0) {
					if (this.tagStack[0] instanceof Array && this.tagStack[0].length > 0) {
						this.closeAllTagsOnSameLevel(token)
					}
					break
				}
			}
		}
	}

	addTagToStack(tag) {
		if (this.tagStack[0] instanceof Array) {
			this.tagStack[0].unshift(tag)
		} else {
			this.tagStack.unshift(tag)
		}
	}

	closeAllTagsOnSameLevel(token, { clearGuard } = {}) {
		if (this.tagStack.length === 0) return
		while (this.tagStack[0] instanceof Array && this.tagStack[0].length === 0) {
			this.tagStack.shift()
		}
		if (clearGuard) {
			while (this.tagStack.length > 0 && !this.tagStack[0].guard) {
				this.tagStack.shift()
			}
			if (this.tagStack.length > 0 && this.tagStack[0].guard) {
				this.tagStack.shift()
			}
			while (this.tagStack[0] instanceof Array && this.tagStack[0].length === 0) {
				this.tagStack.shift()
			}
			if (this.peek()?.type === 'outdent' || this.peek()?.type === 'newline' || this.peek()?.type === 'eos') {
				return
			}
		}
		if (this.tagStack.length < 1 || this.tagStack[0].guard) return
		const startTags = this.tagStack[0] instanceof Array ? this.tagStack.shift() : [this.tagStack.shift()]
		for (const startTag of startTags) {
			if (['PugText', 'PugStartTagInterpolation', 'HTMLComment'].includes(startTag.type)) return
			if (startTag.selfClosing) continue
			this.tokenBuffer.push({
				type: 'EndTag',
				name: startTag.name.toLowerCase(),
				loc: token.loc,
				range: token.range
			})
		}
	}

	createTokenFromPugNode(token, type = LEXER_TOKEN_MAP[token.type], content = { value: token.val }, loc = token.loc) {
		return {
			type,
			...content,
			loc: this.pugLocToEslintLoc(loc),
			range: this.getRangeFromPugLoc(loc)
		}
	}

	pugLocToEslintLoc(loc) {
		return {
			start: {
				line: loc.start.line,
				column: loc.start.column - 1
			},
			end: {
				line: loc.end.line,
				column: loc.end.column - 1
			}
		}
	}

	getRangeFromPugLoc(loc) {
		return [
			this.lineToOffset[loc.start.line - 1] + loc.start.column - 1,
			this.lineToOffset[loc.end.line - 1] + loc.end.column - 1
		]
	}

	getLocFromOffset(offset) {
		const line = this.text.slice(0, offset).split('\n').length
		const column = offset - this.lineToOffset[line - 1]
		return {
			line,
			column
		}
	}
}
