'use strict'

const path = require('path')
const fs = require('fs')
const {promises: fsPromises} = fs

/**
 * A small JSON-file database with queued load and save operations.
 * @param {string} filepath Path to the JSON database file.
 * @param {...any} jsonArgs Arguments forwarded to JSON.stringify.
 */
class Database {
  constructor(filepath, ...jsonArgs) {
    this.file = path.resolve(filepath)
    this.logger = console
    this._jsonArgs = jsonArgs
    this._state = false
    this._queue = []
    this._loadFailed = false
    this._data = {}

    this._load()

    this._interval = setInterval(() => {
      this._runNext().catch((error) => this.logger.error(error))
    }, 1000)

    // Do not keep a process alive solely for this library's background queue.
    if (typeof this._interval.unref === 'function') this._interval.unref()
  }

  get data() {
    return this._data
  }

  set data(value) {
    this._data = value
    // Assigning data explicitly allows the caller to intentionally replace a
    // file that could not be parsed during load.
    this._loadFailed = false
    this.save()
  }

  /** Queue a reload from disk. */
  load() {
    this._queue.push('_load')
  }

  /** Queue a save to disk. */
  save() {
    this._queue.push('_save')
  }

  /** Stop the background queue timer. */
  close() {
    clearInterval(this._interval)
  }

  _load() {
    try {
      if (!fs.existsSync(this.file)) {
        this._data = {}
        this._loadFailed = false
        return this._data
      }

      this._data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this._loadFailed = false
      return this._data
    } catch (error) {
      this.logger.error(error)
      // Keep the file untouched if it is malformed; a later queued save is
      // blocked until the caller explicitly assigns replacement data.
      this._loadFailed = true
      if (this._data === undefined) this._data = {}
      return this._data
    }
  }

  async _runNext() {
    if (this._state || !this._queue.length) return

    this._state = true
    const method = this._queue.shift()
    try {
      await Promise.resolve(this[method]())
    } catch (error) {
      this.logger.error(error)
    } finally {
      this._state = false
    }
  }

  async _save() {
    if (this._loadFailed) {
      throw new Error(`Refusing to overwrite malformed database JSON: ${this.file}`)
    }

    const directory = path.dirname(this.file)
    await fsPromises.mkdir(directory, {recursive: true})

    const serialized = JSON.stringify(this._data, ...this._jsonArgs)
    if (typeof serialized !== 'string') {
      throw new TypeError('Database data must be serializable to a JSON string')
    }

    const temporaryFile = `${this.file}.${process.pid}.${Date.now()}.tmp`
    await fsPromises.writeFile(temporaryFile, serialized, 'utf8')
    await fsPromises.rename(temporaryFile, this.file)
    return this.file
  }
}

module.exports = Database
module.exports.Database = Database
