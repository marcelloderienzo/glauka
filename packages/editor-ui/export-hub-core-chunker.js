  const MODULAR_PRESETS = Object.freeze({
    compact: Object.freeze({
      id: "compact",
      targetWords: 1000,
      maxWords: 1400,
    }),
    balanced: Object.freeze({
      id: "balanced",
      targetWords: 1800,
      maxWords: 2300,
    }),
    extended: Object.freeze({
      id: "extended",
      targetWords: 3000,
      maxWords: 3600,
    }),
  });
  const MODULAR_FORMATS = Object.freeze(["md", "txt", "html", "docx", "pdf"]);

  const TreeChunker = (function () {
    function countWords(text) {
      const s = String(text ?? "").trim();
      return s ? s.split(/\s+/).length : 0;
    }

    function nodeOwnWords(node) {
      return countWords(node?.text) + countWords(node?.notes);
    }

    function subtreeWordCount(root) {
      if (!root || typeof root !== "object") return 0;
      let total = 0;
      const stack = [{ n: root, d: 0 }];
      const seen = new Set();
      while (stack.length) {
        const { n, d } = stack.pop();
        if (!n || typeof n !== "object" || seen.has(n) || d > 100) continue;
        seen.add(n);
        total += nodeOwnWords(n);
        const kids = Array.isArray(n.children) ? n.children : [];
        for (let i = kids.length - 1; i >= 0; i--)
          stack.push({ n: kids[i], d: d + 1 });
      }
      return total;
    }

    function clonePreparedTree(node, prefix = "", numberIt = false, depth = 0, seen = new Set(), originSeq = { val: 0 }) {
      if (!node || typeof node !== "object" || seen.has(node) || depth > 100)
        return null;
      seen.add(node);
      const rawText = String(node.text ?? "");
      const exportNumber = depth > 0 ? prefix : "";
      const displayText =
        numberIt && exportNumber ? exportNumber + " " + rawText : rawText;
      const copy = {
        ...node,
        text: displayText,
        _rawText: rawText,
        _exportNumber: exportNumber,
        _originId: ++originSeq.val,
        children: [],
      };
      const kids = Array.isArray(node.children) ? node.children : [];
      const baseNum = prefix ? prefix.replace(/\.$/, "") : "";
      kids.forEach((child, idx) => {
        const num =
          depth === 0 ? idx + 1 + "." : baseNum + "." + (idx + 1);
        const cloned = clonePreparedTree(
          child,
          num,
          numberIt,
          depth + 1,
          seen,
          originSeq,
        );
        if (cloned) copy.children.push(cloned);
      });
      seen.delete(node);
      return copy;
    }

    function resolvePreset(name) {
      return MODULAR_PRESETS[name] || MODULAR_PRESETS.balanced;
    }

    function makeContinuationL1(l1Node, sliceChildren, isContinuation) {
      const baseTitle = String(l1Node.text || "");
      return {
        ...l1Node,
        text: isContinuation ? baseTitle + " (continua)" : baseTitle,
        notes: isContinuation ? "" : l1Node.notes,
        _isContinuation: isContinuation,
        children: sliceChildren,
      };
    }

    function buildGroupWordCount(preparedRoot, group) {
      let sum = group.includeRootNotes
        ? nodeOwnWords(preparedRoot)
        : countWords(preparedRoot.text);
      for (const item of group.l1) sum += subtreeWordCount(item);
      return sum;
    }

    function splitSingleRoot(
      root,
      {
        preset = "balanced",
        hierarchicalNumbering = true,
        includeHeader = true,
        extension = "md",
        numberOnly = false,
      } = {},
    ) {
      const cfg = resolvePreset(preset);
      const prepared = clonePreparedTree(root, "", !!hierarchicalNumbering);
      if (!prepared) throw Error("Albero mappa non valido.");
      const totalWords = subtreeWordCount(prepared);
      const kids = prepared.children || [];

      if (numberOnly || totalWords <= cfg.maxWords || !kids.length) {
        const name = safe(prepared._rawText || prepared.text) + "." + extension;
        return [
          {
            part_index: 1,
            total_parts: 1,
            suggested_filename: name,
            context_header: null,
            nodes_tree: prepared,
            word_count: totalWords,
          },
        ];
      }

      const target = cfg.targetWords;
      const max = cfg.maxWords;
      const rootBaseWords = nodeOwnWords(prepared);
      const rawGroups = [];
      let current = {
        includeRootNotes: true,
        l1: [],
        words: rootBaseWords,
      };

      const flushCurrent = () => {
        if (current.l1.length) rawGroups.push(current);
        current = {
          includeRootNotes: false,
          l1: [],
          words: countWords(prepared.text),
        };
      };

      for (const l1 of kids) {
        const w1 = subtreeWordCount(l1);
        if (w1 <= max) {
          if (
            current.l1.length > 0 &&
            (current.words >= target || current.words + w1 > max)
          ) {
            flushCurrent();
          }
          current.l1.push(l1);
          current.words += w1;
          continue;
        }

        // Rule 3: L1 subtree alone exceeds maxWords -> split its L2 children sequentially
        const l2List = l1.children || [];
        if (!l2List.length) {
          if (current.l1.length > 0) flushCurrent();
          current.l1.push(l1);
          current.words += w1;
          flushCurrent();
          continue;
        }

        if (current.l1.length > 0 && current.words >= Math.round(target * 0.5)) {
          flushCurrent();
        }
        const l1HeadWords = nodeOwnWords(l1);
        let l2Slice = [];
        let sliceWords = current.words + l1HeadWords;
        let sliceCount = 0;

        for (const l2 of l2List) {
          const w2 = subtreeWordCount(l2);
          if (
            l2Slice.length > 0 &&
            (sliceWords >= target || sliceWords + w2 > max)
          ) {
            current.l1.push(makeContinuationL1(l1, l2Slice, sliceCount > 0));
            flushCurrent();
            sliceCount++;
            l2Slice = [];
            sliceWords =
              countWords(prepared.text) +
              countWords(l1.text + " (continua)");
          }
          l2Slice.push(l2);
          sliceWords += w2;
        }
        if (l2Slice.length) {
          current.l1.push(makeContinuationL1(l1, l2Slice, sliceCount > 0));
          current.words = sliceWords;
        }
      }
      if (current.l1.length) rawGroups.push(current);

      for (const g of rawGroups) g.wordCount = buildGroupWordCount(prepared, g);

      // Rule 4: Anti-Orphan protection (< 25% of targetWords)
      const orphanThreshold = Math.round(target * 0.25);
      while (
        rawGroups.length > 1 &&
        rawGroups[rawGroups.length - 1].wordCount < orphanThreshold
      ) {
        const tail = rawGroups.pop();
        const prev = rawGroups[rawGroups.length - 1];
        for (const branch of tail.l1) {
          const lastPrev = prev.l1[prev.l1.length - 1];
          if (
            lastPrev &&
            branch._isContinuation &&
            lastPrev._originId === branch._originId
          ) {
            lastPrev.children = lastPrev.children.concat(branch.children || []);
          } else {
            prev.l1.push(branch);
          }
        }
        prev.wordCount = buildGroupWordCount(prepared, prev);
      }

      const totalParts = rawGroups.length;
      const pad = Math.max(2, String(totalParts).length);
      const mapTitle = prepared._rawText || prepared.text || "Mappa";
      const stem = safe(mapTitle);

      return rawGroups.map((group, idx) => {
        const partIndex = idx + 1;
        const nodesTree = {
          ...prepared,
          ...(group.includeRootNotes ? {} : { notes: "" }),
          children: group.l1,
        };
        const sections = group.l1.map((b) => String(b.text || "").trim());
        const prevGroup = idx > 0 ? rawGroups[idx - 1] : null;
        const prevLast = prevGroup
          ? prevGroup.l1[prevGroup.l1.length - 1]
          : null;
        const contextHeader =
          includeHeader && totalParts > 1
            ? {
                title: mapTitle,
                part_index: partIndex,
                total_parts: totalParts,
                partLabel: "Parte " + partIndex + " di " + totalParts,
                sections,
                previousLastSection: prevLast
                  ? String(prevLast.text || "").trim()
                  : null,
              }
            : null;
        const filename =
          totalParts === 1
            ? stem + "." + extension
            : String(partIndex).padStart(pad, "0") +
              "_" +
              stem +
              "_Parte" +
              partIndex +
              "." +
              extension;
        return {
          part_index: partIndex,
          total_parts: totalParts,
          suggested_filename: filename,
          context_header: contextHeader,
          nodes_tree: nodesTree,
          word_count: group.wordCount,
        };
      });
    }

    function chunkTabs(tabs, options = {}) {
      const list = Array.isArray(tabs) ? tabs : [];
      const ext = String(options.extension || "md").toLowerCase();
      const all = [];
      for (const tab of list) {
        const root = tab?.state?.root || tab?.root || tab;
        const chunks = splitSingleRoot(root, options);
        for (const chunk of chunks) all.push(chunk);
      }
      const total = all.length;
      const pad = Math.max(2, String(total).length);
      const seenNames = new Set();
      return all.map((chunk, idx) => {
        const globalIndex = idx + 1;
        const baseRaw =
          chunk.nodes_tree?._rawText || chunk.nodes_tree?.text || "Mappa";
        const stem = safe(baseRaw);
        const keepSimpleTabName = !!options.numberOnly && (chunk.total_parts || 1) === 1;
        let name =
          total === 1 || keepSimpleTabName
            ? stem + "." + ext
            : String(globalIndex).padStart(pad, "0") +
              "_" +
              stem +
              "_Parte" +
              chunk.part_index +
              "." +
              ext;
        if (seenNames.has(name.toLowerCase())) {
          let n = 2;
          const noExt = name.slice(0, -(ext.length + 1));
          while (seenNames.has((noExt + "_" + n + "." + ext).toLowerCase())) n++;
          name = noExt + "_" + n + "." + ext;
        }
        seenNames.add(name.toLowerCase());
        return {
          ...chunk,
          suggested_filename: name,
        };
      });
    }

    const LISTEN_WORDS = 2000;

    function subtreeNodeCount(root) {
      if (!root || typeof root !== "object") return 0;
      let total = 0;
      const stack = [root];
      const seen = new Set();
      while (stack.length) {
        const n = stack.pop();
        if (!n || typeof n !== "object" || seen.has(n)) continue;
        seen.add(n);
        total += 1;
        const kids = Array.isArray(n.children) ? n.children : [];
        for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
      }
      return total;
    }

    function cloneShell(node, continuation) {
      const copy = { ...node, children: [] };
      if (continuation) {
        const label = String(node.text || "").replace(/ \(continua\)$/, "");
        copy.text = label + " (continua)";
        copy.notes = "";
      }
      return copy;
    }

    function splitPreparedByNodes(node, maxNodes) {
      const budget = Math.max(1, maxNodes | 0);
      if (!node || typeof node !== "object") return [];
      if (subtreeNodeCount(node) <= budget) return [node];
      if (budget === 1) {
        const shell = cloneShell(node, false);
        const rest = [];
        for (const child of node.children || [])
          rest.push(...splitPreparedByNodes(child, 1));
        return [shell, ...rest];
      }
      const pieces = [];
      let shell = cloneShell(node, false);
      let count = 1;
      const flush = () => {
        if (shell.children.length) pieces.push(shell);
        shell = cloneShell(node, true);
        count = 1;
      };
      for (const child of node.children || []) {
        const childCount = subtreeNodeCount(child);
        if (count + childCount <= budget) {
          shell.children.push(child);
          count += childCount;
          continue;
        }
        if (shell.children.length) flush();
        if (1 + childCount <= budget) {
          shell.children.push(child);
          count += childCount;
          continue;
        }
        const subs = splitPreparedByNodes(child, budget - 1);
        for (const sub of subs) {
          const subCount = subtreeNodeCount(sub);
          if (shell.children.length && count + subCount > budget) flush();
          shell.children.push(sub);
          count += subCount;
        }
      }
      if (shell.children.length || !pieces.length) pieces.push(shell);
      return pieces;
    }

    function minPackCount(atoms, maxNodes) {
      if (!atoms.length) return 0;
      let files = 1;
      let nodes = 0;
      for (const atom of atoms) {
        if (!nodes) {
          nodes = atom.nodes;
          continue;
        }
        if (nodes + atom.nodes > maxNodes) {
          files += 1;
          nodes = atom.nodes;
        } else nodes += atom.nodes;
      }
      return files;
    }

    function packListen(atoms, maxNodes) {
      const groups = [];
      let cur = [];
      let words = 0;
      let nodes = 0;
      const close = () => {
        if (!cur.length) return;
        groups.push(cur);
        cur = [];
        words = 0;
        nodes = 0;
      };
      for (const atom of atoms) {
        if (
          cur.length &&
          (nodes + atom.nodes > maxNodes ||
            words >= LISTEN_WORDS ||
            (words >= 1200 && words + atom.words > LISTEN_WORDS))
        )
          close();
        cur.push(atom);
        words += atom.words;
        nodes += atom.nodes;
      }
      close();
      return groups;
    }

    function packExact(atoms, requested, maxNodes) {
      if (!atoms.length) return [];
      const minFiles = minPackCount(atoms, maxNodes);
      const maxFiles = atoms.length;
      const k = Math.max(minFiles, Math.min(requested | 0 || minFiles, maxFiles));
      const totalWords = atoms.reduce((sum, atom) => sum + atom.words, 0);
      const target = totalWords / k;
      const groups = [];
      let i = 0;
      for (let g = 0; g < k && i < atoms.length; g++) {
        const after = k - g - 1;
        const cur = [];
        let nodes = 0;
        let words = 0;
        while (i < atoms.length) {
          const remainAfter = atoms.length - (i + 1);
          if (remainAfter < after) break;
          const atom = atoms[i];
          if (cur.length && nodes + atom.nodes > maxNodes) break;
          if (cur.length && words >= target && after > 0 && remainAfter >= after)
            break;
          cur.push(atom);
          nodes += atom.nodes;
          words += atom.words;
          i += 1;
        }
        if (!cur.length && i < atoms.length) cur.push(atoms[i++]);
        if (cur.length) groups.push(cur);
      }
      while (i < atoms.length) {
        const last = groups[groups.length - 1];
        const lastNodes = last
          ? last.reduce((sum, atom) => sum + atom.nodes, 0)
          : maxNodes;
        if (last && last.length && lastNodes + atoms[i].nodes <= maxNodes)
          last.push(atoms[i++]);
        else groups.push([atoms[i++]]);
      }
      return groups.filter((group) => group.length);
    }

    function atomsFromTabs(tabs, maxNodes, numbering) {
      const atoms = [];
      let splitTabs = 0;
      for (const tab of tabs) {
        const root = tab?.state?.root || tab?.root || tab;
        if (!root || typeof root !== "object") continue;
        const numbered = clonePreparedTree(root, "", !!numbering) || root;
        const pieces = splitPreparedByNodes(numbered, maxNodes);
        if (pieces.length > 1) splitTabs += 1;
        const title = String(
          numbered._rawText || numbered.text || tab?.title || "Mappa",
        );
        pieces.forEach((tree, idx) => {
          atoms.push({
            tree,
            nodes: subtreeNodeCount(tree),
            words: subtreeWordCount(tree),
            part: idx + 1,
            parts: pieces.length,
            title,
          });
        });
      }
      return { atoms, splitTabs };
    }

    function chunkName(group, index, total, ext) {
      const first = group[0];
      const stem = safe(first.title || "Mappa");
      if (total === 1) {
        return group.length === 1 && first.parts === 1
          ? stem + "." + ext
          : "neuromap_" + group.length + "_schede." + ext;
      }
      const pad = String(index + 1).padStart(Math.max(2, String(total).length), "0");
      if (group.length === 1 && first.parts > 1)
        return pad + "_" + stem + "_Parte" + first.part + "." + ext;
      return pad + "_" + stem + "." + ext;
    }

    function prepareSheets(tabs, numbering) {
      const sheets = [];
      for (const tab of tabs) {
        const root = tab?.state?.root || tab?.root || tab;
        if (!root || typeof root !== "object") continue;
        const tree = clonePreparedTree(root, "", !!numbering) || root;
        const nodes = [];
        const parent = new Map();
        const walk = (node, up) => {
          nodes.push(node);
          if (up) parent.set(node, up);
          for (const child of node.children || []) walk(child, node);
        };
        walk(tree, null);
        sheets.push({
          tree,
          parent,
          nodes,
          words: subtreeWordCount(tree),
          title: String(tree._rawText || tree.text || tab?.title || "Mappa"),
        });
      }
      return sheets;
    }

    function forestFromNodes(nodes, parent) {
      const included = new Set(nodes);
      const clones = new Map();
      for (const node of nodes) clones.set(node, { ...node, children: [] });
      const roots = [];
      for (const node of nodes) {
        const clone = clones.get(node);
        const up = parent.get(node);
        if (up && included.has(up)) clones.get(up).children.push(clone);
        else roots.push(clone);
      }
      return roots;
    }

    function evenGroups(sheets, fileCount) {
      const flat = [];
      for (const sheet of sheets)
        for (const node of sheet.nodes) flat.push({ node, sheet });
      const total = flat.length;
      const k = Math.max(1, Math.min(fileCount | 0 || 1, total));
      const base = Math.floor(total / k);
      let extra = total % k;
      const groups = [];
      let cursor = 0;
      for (let g = 0; g < k; g++) {
        const size = base + (extra > 0 ? 1 : 0);
        if (extra > 0) extra -= 1;
        const slice = flat.slice(cursor, cursor + size);
        cursor += size;
        const bySheet = [];
        for (const item of slice) {
          let bucket = bySheet.find((entry) => entry.sheet === item.sheet);
          if (!bucket) {
            bucket = { sheet: item.sheet, nodes: [] };
            bySheet.push(bucket);
          }
          bucket.nodes.push(item.node);
        }
        const trees = [];
        for (const bucket of bySheet)
          trees.push(...forestFromNodes(bucket.nodes, bucket.sheet.parent));
        groups.push({
          trees,
          nodes: slice.length,
          words: slice.reduce((sum, item) => sum + nodeOwnWords(item.node), 0),
          title: slice[0].sheet.title,
        });
      }
      return groups;
    }

    function wantedFileCount(mode, sheetCount, concepts, words, requested) {
      if (!concepts) return 0;
      if (mode === "one") return 1;
      if (mode === "sheet" || mode === "each") return sheetCount;
      if (mode === "concept") return concepts;
      if (mode === "listen") {
        const byNodes = Math.ceil(concepts / 80);
        const byWords = Math.ceil(words / LISTEN_WORDS);
        return Math.max(1, Math.min(concepts, Math.max(byNodes, byWords)));
      }
      const asked = requested | 0;
      return Math.max(1, Math.min(concepts, asked > 0 ? asked : 1));
    }

    function plan(tabs, options = {}) {
      const list = Array.isArray(tabs) ? tabs : [];
      const ext = String(options.extension || "md").toLowerCase();
      const mode = options.mode || "one";
      const sheets = prepareSheets(list, options.hierarchicalNumbering);
      const concepts = sheets.reduce((sum, sheet) => sum + sheet.nodes.length, 0);
      const totalWords = sheets.reduce((sum, sheet) => sum + sheet.words, 0);
      const wanted = wantedFileCount(
        mode,
        sheets.length,
        concepts,
        totalWords,
        options.fileCount,
      );
      let groups = [];
      if (!concepts) groups = [];
      else if (wanted === 1)
        groups = [
          {
            trees: sheets.map((sheet) => sheet.tree),
            nodes: concepts,
            words: totalWords,
            title: sheets[0].title,
          },
        ];
      else if ((mode === "sheet" || mode === "each") && wanted === sheets.length)
        groups = sheets.map((sheet) => ({
          trees: [sheet.tree],
          nodes: sheet.nodes.length,
          words: sheet.words,
          title: sheet.title,
        }));
      else groups = evenGroups(sheets, wanted);
      const files = groups.length;
      const seen = new Set();
      const chunks = groups.map((group, idx) => {
        const stem = safe(group.title || "Mappa");
        let name =
          files === 1
            ? group.trees.length === 1
              ? stem + "." + ext
              : "neuromap_" + group.trees.length + "_schede." + ext
            : String(idx + 1).padStart(Math.max(2, String(files).length), "0") +
              "_" +
              stem +
              "." +
              ext;
        const dot = name.lastIndexOf(".");
        const base = name.slice(0, dot);
        const suffix = name.slice(dot);
        let n = 2;
        while (seen.has(name.toLowerCase())) name = base + "_" + n++ + suffix;
        seen.add(name.toLowerCase());
        return {
          part_index: idx + 1,
          total_parts: files,
          suggested_filename: name,
          context_header: null,
          nodes_tree: group.trees[0],
          nodes_trees: group.trees,
          word_count: group.words,
          node_count: group.nodes,
        };
      });
      return {
        mode,
        atoms: concepts,
        concepts,
        sheets: sheets.length,
        minFiles: concepts ? 1 : 0,
        maxFiles: concepts,
        files,
        raised: false,
        splitTabs: 0,
        totalWords,
        totalNodes: concepts,
        avgWords: Math.round(totalWords / Math.max(1, files)),
        avgNodes: Math.round(concepts / Math.max(1, files)),
        chunks,
      };
    }

    function estimate(tabs, options = {}) {
      const list = Array.isArray(tabs) ? tabs : [];
      if (!list.length) return { files: 0, totalWords: 0, avgWords: 0 };
      const splitMode = options.splitMode || "single";
      if (splitMode === "modular") {
        const chunks = chunkTabs(list, { ...options, numberOnly: false });
        const totalWords = chunks.reduce((s, c) => s + c.word_count, 0);
        return {
          files: chunks.length,
          totalWords,
          avgWords: Math.round(totalWords / Math.max(1, chunks.length)),
        };
      }
      const roots = list.map((t) => t?.state?.root || t?.root || t);
      const wordCounts = roots.map(subtreeWordCount);
      const totalWords = wordCounts.reduce((a, b) => a + b, 0);
      const files = splitMode === "tabs" && roots.length > 1 ? roots.length : 1;
      return {
        files,
        totalWords,
        avgWords: Math.round(totalWords / Math.max(1, files)),
      };
    }

    return Object.freeze({
      PRESETS: MODULAR_PRESETS,
      FORMATS: MODULAR_FORMATS,
      countWords,
      subtreeWordCount,
      chunkTree: splitSingleRoot,
      chunkTabs,
      plan,
      estimate,
    });
  })();
