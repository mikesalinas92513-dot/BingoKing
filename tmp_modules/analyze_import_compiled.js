const fs = require('fs');

function createDeserializer() {
  global.cc = global.cc || {
    debug: { getError: () => '' },
    errorID: () => {},
    game: { _isCloning: false },
  };

  class Pool {
    constructor(cleaner) {
      this.cleaner = cleaner;
      this.items = [];
    }
    _get() {
      return this.items.pop() || null;
    }
    put(obj) {
      if (this.cleaner) this.cleaner(obj);
      this.items.push(obj);
    }
  }

  const jsStub = {
    default: {
      _getClassById: () => null,
      getClassName: (k) => (k && k.name) || 'Unknown',
      Pool,
    },
  };

  function vec4Assign(a, b) {
    a.x = b[1];
    a.y = b[2];
    a.z = b[3];
    a.w = b[4];
  }

  function decodeObj(data, raw) {
    const d = data[4][raw[0]];
    const clsMeta = d[0];
    const inst = new clsMeta[0]();
    const fields = clsMeta[1];
    const base = clsMeta[2];
    const stop = d[d.length - 1];

    let n = 1;
    for (; n < stop; ++n) inst[fields[d[n]]] = raw[n];
    for (; n < raw.length; ++n) ops[clsMeta[d[n] + base]](data, inst, fields[d[n]], raw[n]);

    return inst;
  }

  function decodeCustom(a, Ctor, d) {
    const c = new Ctor();
    if (c._deserialize) c._deserialize(d, a[0]);
    else cc.errorID(5303, jsStub.default.getClassName(Ctor));
    return c;
  }

  function opRef(a, obj, key, idx) {
    if (idx >= 0) obj[key] = a[5][idx];
    else a[7][3 * ~idx] = obj;
  }

  function arrOp(inner) {
    return function opArr(a, obj, key, list) {
      obj[key] = list;
      for (let i = 0; i < list.length; i++) inner(a, list, i, list[i]);
    };
  }

  function opPending(a, obj, key, idx) {
    obj[key] = null;
    a[8][idx] = obj;
  }

  function opEmbeddedObj(a, obj, key, raw) {
    obj[key] = decodeObj(a, raw);
  }

  function resolveClass(classFinder, classId, out, propIndex, allowLazy, silent) {
    let Ctor = classFinder(classId);
    if (!Ctor) {
      if (allowLazy) {
        out[propIndex] = (function lazyFactory(target, key, id) {
          return function lazyCtor() {
            let Real = classFinder(id);
            if (!Real) {
              if (!silent) {
                // ignore missing class warning in local analyzer
              }
              Real = Object;
            }
            target[key] = Real;
            return new Real();
          };
        })(out, propIndex, classId);
        return;
      }
      Ctor = Object;
    }
    out[propIndex] = Ctor;
  }

  function preprocessClasses(json, allowLazy, classFinder) {
    const finder = classFinder || jsStub.default._getClassById;
    const classes = json[3];
    for (let i = 0; i < classes.length; i++) {
      const c = classes[i];
      if (typeof c !== 'string') {
        if (typeof c[0] === 'function') throw new Error('Can not deserialize the same JSON data again.');
        resolveClass(finder, c[0], c, 0, allowLazy, classFinder);
      } else {
        resolveClass(finder, c, classes, i, allowLazy, classFinder);
      }
    }
  }

  function patchClassRefs(json) {
    const table = json[4];
    if (!table) return;
    const classes = json[3];
    for (let i = 0; i < table.length; i++) {
      const row = table[i];
      row[0] = classes[row[0]];
    }
  }

  class Details {
    constructor() {
      this.uuidList = null;
      this.uuidPropList = null;
      this.uuidObjList = null;
    }
    init(data) {
      this.uuidObjList = data[8];
      this.uuidPropList = data[9];
      this.uuidList = data[10];
    }
    reset() {
      this.uuidList = null;
      this.uuidPropList = null;
      this.uuidObjList = null;
    }
  }

  Details.pool = new Pool((x) => x.reset());
  Details.pool.get = function getDetails() {
    return this._get() || new Details();
  };

  class V2 {
    constructor() {
      this.x = 0;
      this.y = 0;
    }
  }
  class V3 {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.z = 0;
    }
  }
  class V4 {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.z = 0;
      this.w = 0;
    }
  }
  class Q {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.z = 0;
      this.w = 1;
    }
  }
  class Color {
    constructor() {
      this._val = 0;
    }
  }
  class Size {
    constructor() {
      this.width = 0;
      this.height = 0;
    }
  }
  class Rect {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.width = 0;
      this.height = 0;
    }
  }
  class Mat4 {
    static fromArray(obj, arr, start) {
      obj.m = arr.slice(start, start + 16);
    }
  }

  const valueCtors = [V2, V3, V4, Q, Color, Size, Rect, Mat4];
  const valueSetters = [
    (a, b) => {
      a.x = b[1];
      a.y = b[2];
    },
    (a, b) => {
      a.x = b[1];
      a.y = b[2];
      a.z = b[3];
    },
    vec4Assign,
    vec4Assign,
    (a, b) => {
      a._val = b[1];
    },
    (a, b) => {
      a.width = b[1];
      a.height = b[2];
    },
    (a, b) => {
      a.x = b[1];
      a.y = b[2];
      a.width = b[3];
      a.height = b[4];
    },
    (a, b) => {
      Mat4.fromArray(a, b, 1);
    },
  ];

  const ops = Array(13);
  ops[0] = (a, obj, key, val) => {
    obj[key] = val;
  };
  ops[1] = opRef;
  ops[2] = arrOp(opRef);
  ops[3] = arrOp(opPending);
  ops[4] = opEmbeddedObj;
  ops[5] = (a, obj, key, val) => {
    valueSetters[val[0]](obj[key], val);
  };
  ops[6] = opPending;
  ops[7] = (a, obj, key, val) => {
    obj[key].set(val);
  };
  ops[8] = (a, obj, key, val) => {
    const c = new valueCtors[val[0]]();
    valueSetters[val[0]](c, val);
    obj[key] = c;
  };
  ops[9] = arrOp(opEmbeddedObj);
  ops[10] = (a, obj, key, val) => {
    obj[key] = decodeCustom(a, a[3][val[0]], val[1]);
  };
  ops[11] = (a, obj, key, val) => {
    const target = val[0];
    obj[key] = target;
    for (let i = 1; i < val.length; i += 3) ops[val[i + 1]](a, target, val[i], val[i + 2]);
  };
  ops[12] = (a, obj, key, val) => {
    const target = val[0];
    obj[key] = target;
    for (let i = 0; i < target.length; i++) {
      const op = val[i + 1];
      if (op !== 0) ops[op](a, target, i, target[i]);
    }
  };

  function deserializeCompiled(data, details, options) {
    const putBack = !details;
    const d = details || Details.pool.get();
    d.init(data);

    const opts = options || {};
    let version = data[0];
    let preprocessed = false;
    if (typeof version === 'object') {
      preprocessed = version.preprocessed;
      version = version.version;
    }
    if (version < 1) throw new Error('Unsupported version');

    opts._version = version;
    opts.result = d;
    data[0] = opts;

    if (!preprocessed) {
      preprocessClasses(data, false, opts.classFinder);
      patchClassRefs(data);
    }

    cc.game._isCloning = true;

    const objs = data[5];
    const classList = data[3];
    const customRefs = data[6];
    const customCount = customRefs === 0 ? 0 : customRefs.length;

    let rootIndex = objs[objs.length - 1];
    let decodeUntil = objs.length - customCount;
    if (typeof rootIndex !== 'number') {
      rootIndex = 0;
    } else {
      if (rootIndex < 0) rootIndex = ~rootIndex;
      decodeUntil -= 1;
    }

    for (let i = 0; i < decodeUntil; i++) objs[i] = decodeObj(data, objs[i]);

    let pos = decodeUntil;
    for (let i = 0; i < customCount; i++, pos++) {
      let ref = customRefs[i];
      const raw = objs[pos];
      if (ref >= 0) {
        objs[pos] = decodeCustom(data, classList[ref], raw);
      } else {
        ref = ~ref;
        ops[ref](data, objs, pos, raw);
      }
    }

    cc.game._isCloning = false;

    if (data[7]) {
      const links = data[7];
      const keys = data[2];
      const endIndex = links.length - 1;
      let i = 0;
      const split = 3 * links[endIndex];
      for (; i < split; i += 3) {
        const target = links[i];
        const keyIndex = links[i + 1];
        const val = opts[links[i + 2]];
        if (keyIndex >= 0) target[keys[keyIndex]] = val;
        else target[~keyIndex] = val;
      }
      for (; i < endIndex; i += 3) {
        const target = opts[links[i]];
        const val = opts[links[i + 2]];
        const keyIndex = links[i + 1];
        if (keyIndex >= 0) target[keys[keyIndex]] = val;
        else target[~keyIndex] = val;
      }
    }

    const keys = data[2];
    const uuids = data[1];
    const uuidObjs = data[8];
    const uuidProps = data[9];
    const uuidList = data[10];

    for (let i = 0; i < uuidObjs.length; i++) {
      let o = uuidObjs[i];
      if (typeof o === 'number') uuidObjs[i] = objs[o];

      let p = uuidProps[i];
      if (typeof p === 'number') {
        p = p >= 0 ? keys[p] : ~p;
        uuidProps[i] = p;
      }

      let u = uuidList[i];
      if (typeof u === 'number') uuidList[i] = uuids[u];
    }

    if (putBack) Details.pool.put(d);
    return opts[rootIndex];
  }

  function unpackJSONs(data, classFinder) {
    if (data[0] < 1) throw new Error('Unsupported version');
    preprocessClasses(data, true, classFinder);
    patchClassRefs(data);

    const marker = { preprocessed: true, version: data[0] };
    const uuids = data[1];
    const keys = data[2];
    const classes = data[3];
    const map = data[4];
    const assets = data[5];

    for (let i = 0; i < assets.length; i++) assets[i].unshift(marker, uuids, keys, classes, map);
    return assets;
  }

  return { deserializeCompiled, unpackJSONs };
}

function walk(obj, fn, seen = new Set()) {
  if (!obj || typeof obj !== 'object') return;
  if (seen.has(obj)) return;
  seen.add(obj);
  fn(obj);
  if (Array.isArray(obj)) {
    for (const v of obj) walk(v, fn, seen);
  } else {
    for (const k of Object.keys(obj)) walk(obj[k], fn, seen);
  }
}

function createClassFinder() {
  const cache = new Map();
  return function classFinder(id) {
    if (cache.has(id)) return cache.get(id);
    function C() {}
    cache.set(id, C);
    return C;
  };
}

function findPatternAssets(path) {
  const raw = JSON.parse(fs.readFileSync(path, 'utf8'));
  const { deserializeCompiled, unpackJSONs } = createDeserializer();
  const classFinder = createClassFinder();
  const assets = unpackJSONs(raw, classFinder);

  const keywordKeys = [
    'm_gameLineSetting',
    'm_listLineID',
    'm_lineID',
    'm_listLineCrtl',
    'm_listPreWinItem',
    'm_listWinItem',
    'm_listLineSetting',
  ];

  const hits = [];
  let failCount = 0;

  for (let i = 0; i < assets.length; i++) {
    let root;
    try {
      root = deserializeCompiled(assets[i], null, { classFinder });
    } catch (err) {
      failCount++;
      continue;
    }

    let found = false;
    const hitKeys = new Set();

    walk(root, (o) => {
      if (!o || typeof o !== 'object') return;
      for (const k of keywordKeys) {
        if (k in o) {
          found = true;
          hitKeys.add(k);
        }
      }
    });

    if (found) {
      hits.push({ index: i, keys: Array.from(hitKeys).sort() });
    }
  }

  return { total: assets.length, failCount, hits };
}

const target = process.argv[2];
if (!target) {
  console.error('Usage: node analyze_import_compiled.js <compiled-json-path>');
  process.exit(1);
}

const result = findPatternAssets(target);
console.log(JSON.stringify(result, null, 2));
