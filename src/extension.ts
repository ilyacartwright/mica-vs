import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as cp from 'child_process';

// ══════════════════════════════════════════════════════════════
//  Данные для подсказок и автодополнения
// ══════════════════════════════════════════════════════════════

interface BuiltinDoc {
    label:       string;
    kind:        vscode.CompletionItemKind;
    detail:      string;
    doc:         string;
    signature?:  string;
    example?:    string;
}

const BUILTINS: BuiltinDoc[] = [
    // Вывод
    {
        label: 'СКАЗАТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'СКАЗАТЬ(значение, ...)',
        doc: 'Выводит значения через пробел с переносом строки.',
        example: 'СКАЗАТЬ("Привет", "мир!")\nСКАЗАТЬ(ф"Результат: {х}")',
    },
    {
        label: 'НАПИСАТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'НАПИСАТЬ(значение)',
        doc: 'Выводит значение без переноса строки.',
        example: 'НАПИСАТЬ("abc")\nНАПИСАТЬ("xyz")',
    },
    {
        label: 'ВВОД', kind: vscode.CompletionItemKind.Function,
        detail: 'ВВОД(подсказка?: текст) → текст',
        doc: 'Читает строку из стандартного ввода. Выводит подсказку если указана.',
        example: 'имя = ВВОД("Введите имя: ")\nчисло = ЦЕЛОЕ(ВВОД("Число: "))',
    },

    // Типы
    {
        label: 'ТИП', kind: vscode.CompletionItemKind.Function,
        detail: 'ТИП(значение) → текст',
        doc: 'Возвращает имя типа: "целое", "число", "текст", "список", "словарь", "булево", "ничто", "ритуал", "модуль", "ветка".',
        example: 'СКАЗАТЬ(ТИП(42))      // целое\nСКАЗАТЬ(ТИП("привет")) // текст',
    },
    {
        label: 'ТЕКСТ', kind: vscode.CompletionItemKind.Function,
        detail: 'ТЕКСТ(значение) → текст',
        doc: 'Конвертирует значение в текстовое представление.',
        example: 'ТЕКСТ(42)    // "42"\nТЕКСТ(ИСТИНА) // "истина"',
    },
    {
        label: 'ЦЕЛОЕ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЦЕЛОЕ(значение) → целое',
        doc: 'Конвертирует значение в целое число.',
        example: 'ЦЕЛОЕ("42")   // 42\nЦЕЛОЕ(3.9)   // 3',
    },
    {
        label: 'ЧИСЛО', kind: vscode.CompletionItemKind.Function,
        detail: 'ЧИСЛО(значение) → число',
        doc: 'Конвертирует значение в число с плавающей точкой.',
        example: 'ЧИСЛО("3.14") // 3.14',
    },
    {
        label: 'БУЛЕВО', kind: vscode.CompletionItemKind.Function,
        detail: 'БУЛЕВО(значение) → булево',
        doc: 'Конвертирует значение в булево (ИСТИНА/ЛОЖЬ).',
        example: 'БУЛЕВО(0) // ложь\nБУЛЕВО(1) // истина',
    },
    {
        label: 'ЧИСЛО_ЛИ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЧИСЛО_ЛИ(значение) → булево',
        doc: 'Проверяет, можно ли преобразовать значение в число.',
        example: 'ЧИСЛО_ЛИ("42")    // истина\nЧИСЛО_ЛИ("abc")   // ложь',
    },

    // Коллекции
    {
        label: 'ДЛИНА', kind: vscode.CompletionItemKind.Function,
        detail: 'ДЛИНА(коллекция) → целое',
        doc: 'Возвращает количество элементов в списке, строке или словаре.',
        example: 'ДЛИНА([1, 2, 3]) // 3\nДЛИНА("привет")  // 6',
    },
    {
        label: 'ДИАПАЗОН', kind: vscode.CompletionItemKind.Function,
        detail: 'ДИАПАЗОН(стоп) / ДИАПАЗОН(старт, стоп, шаг?) → список',
        doc: 'Создаёт список целых чисел.',
        example: 'ДИАПАЗОН(5)       // [0,1,2,3,4]\nДИАПАЗОН(2, 8, 2) // [2,4,6]',
    },
    {
        label: 'ДОБАВИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ДОБАВИТЬ(список, элемент)',
        doc: 'Добавляет элемент в конец списка.',
        example: 'ДОБАВИТЬ(список, 42)',
    },
    {
        label: 'СОРТИРОВАТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'СОРТИРОВАТЬ(список, ключ?) → список',
        doc: 'Возвращает отсортированный список. Не изменяет исходный.',
        example: 'СОРТИРОВАТЬ([3, 1, 2])    // [1, 2, 3]\nСОРТИРОВАТЬ(слова, ЛЯМБДА(с): ДЛИНА(с))',
    },
    {
        label: 'УНИКАЛЬНЫЕ', kind: vscode.CompletionItemKind.Function,
        detail: 'УНИКАЛЬНЫЕ(список) → список',
        doc: 'Удаляет дублирующиеся элементы, сохраняя порядок.',
        example: 'УНИКАЛЬНЫЕ([1, 2, 2, 3]) // [1, 2, 3]',
    },
    {
        label: 'СУММА', kind: vscode.CompletionItemKind.Function,
        detail: 'СУММА(список) → число',
        doc: 'Возвращает сумму всех элементов списка.',
        example: 'СУММА([1, 2, 3, 4]) // 10',
    },
    {
        label: 'МАКС', kind: vscode.CompletionItemKind.Function,
        detail: 'МАКС(список) → значение',
        doc: 'Возвращает максимальный элемент.',
        example: 'МАКС([3, 1, 4, 1, 5]) // 5',
    },
    {
        label: 'МИН', kind: vscode.CompletionItemKind.Function,
        detail: 'МИН(список) → значение',
        doc: 'Возвращает минимальный элемент.',
        example: 'МИН([3, 1, 4, 1, 5]) // 1',
    },
    {
        label: 'СОДЕРЖИТ', kind: vscode.CompletionItemKind.Function,
        detail: 'СОДЕРЖИТ(коллекция, элемент) → булево',
        doc: 'Проверяет наличие элемента. Аналог оператора В.',
        example: 'СОДЕРЖИТ([1, 2, 3], 2) // истина',
    },
    {
        label: 'ПЕРЕВЕРНУТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ПЕРЕВЕРНУТЬ(список) → список',
        doc: 'Возвращает список в обратном порядке.',
        example: 'ПЕРЕВЕРНУТЬ([1, 2, 3]) // [3, 2, 1]',
    },
    {
        label: 'ПЕРЕЧИСЛИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ПЕРЕЧИСЛИТЬ(список) → список пар [индекс, элемент]',
        doc: 'Добавляет к каждому элементу его индекс.',
        example: 'ДЛЯ пара В ПЕРЕЧИСЛИТЬ(["а","б","в"]):\n    СКАЗАТЬ(пара[0], пара[1])',
    },
    {
        label: 'ЗИПП', kind: vscode.CompletionItemKind.Function,
        detail: 'ЗИПП(список1, список2, ...) → список',
        doc: 'Объединяет несколько списков в список кортежей.',
        example: 'ЗИПП([имена, возраст])',
    },

    // Словари
    {
        label: 'КЛЮЧИ', kind: vscode.CompletionItemKind.Function,
        detail: 'КЛЮЧИ(словарь) → список',
        doc: 'Возвращает список ключей словаря.',
        example: 'КЛЮЧИ({"а": 1, "б": 2}) // ["а", "б"]',
    },
    {
        label: 'ЗНАЧЕНИЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЗНАЧЕНИЯ(словарь) → список',
        doc: 'Возвращает список значений словаря.',
        example: 'ЗНАЧЕНИЯ({"а": 1, "б": 2}) // [1, 2]',
    },
    {
        label: 'ЭЛЕМЕНТЫ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЭЛЕМЕНТЫ(словарь) → список пар',
        doc: 'Возвращает список пар [ключ, значение].',
        example: 'ДЛЯ пара В ЭЛЕМЕНТЫ(словарь):\n    СКАЗАТЬ(пара[0], "→", пара[1])',
    },
    {
        label: 'ИМЕЕТ_КЛЮЧ', kind: vscode.CompletionItemKind.Function,
        detail: 'ИМЕЕТ_КЛЮЧ(словарь, ключ) → булево',
        doc: 'Проверяет наличие ключа в словаре.',
        example: 'ИМЕЕТ_КЛЮЧ({"а": 1}, "а") // истина',
    },
    {
        label: 'ПОЛУЧИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ПОЛУЧИТЬ(словарь, ключ, по_умолчанию?) → значение',
        doc: 'Безопасный доступ к ключу с возможностью задать значение по умолчанию.',
        example: 'ПОЛУЧИТЬ(конфиг, "порт", 8080)',
    },
    {
        label: 'СЛИТЬ_СЛ', kind: vscode.CompletionItemKind.Function,
        detail: 'СЛИТЬ_СЛ(словарь1, словарь2) → словарь',
        doc: 'Объединяет два словаря. При конфликте побеждает второй.',
        example: 'итог = СЛИТЬ_СЛ(базовый, пользователь)',
    },

    // Строки
    {
        label: 'ВЕРХНИЙ', kind: vscode.CompletionItemKind.Function,
        detail: 'ВЕРХНИЙ(текст) → текст',
        doc: 'Переводит строку в верхний регистр.',
        example: 'ВЕРХНИЙ("mica") // "MICA"',
    },
    {
        label: 'НИЖНИЙ', kind: vscode.CompletionItemKind.Function,
        detail: 'НИЖНИЙ(текст) → текст',
        doc: 'Переводит строку в нижний регистр.',
        example: 'НИЖНИЙ("MICA") // "mica"',
    },
    {
        label: 'ОБРЕЗАТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ОБРЕЗАТЬ(текст) → текст',
        doc: 'Удаляет пробелы и символы новой строки с обоих концов.',
        example: 'ОБРЕЗАТЬ("  привет  ") // "привет"',
    },
    {
        label: 'РАЗБИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'РАЗБИТЬ(текст, разделитель?) → список',
        doc: 'Разбивает строку по разделителю.',
        example: 'РАЗБИТЬ("а,б,в", ",") // ["а","б","в"]',
    },
    {
        label: 'СОЕДИНИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'СОЕДИНИТЬ(список, разделитель) → текст',
        doc: 'Соединяет элементы списка через разделитель.',
        example: 'СОЕДИНИТЬ(["а","б","в"], "-") // "а-б-в"',
    },
    {
        label: 'ЗАМЕНИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЗАМЕНИТЬ(текст, что, на) → текст',
        doc: 'Заменяет все вхождения подстроки.',
        example: 'ЗАМЕНИТЬ("привет мир", "мир", "MICA")',
    },
    {
        label: 'НАЙТИ', kind: vscode.CompletionItemKind.Function,
        detail: 'НАЙТИ(текст, подстрока) → целое',
        doc: 'Возвращает индекс первого вхождения или -1.',
        example: 'НАЙТИ("привет", "вет") // 3',
    },
    {
        label: 'НАЧИНАЕТСЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'НАЧИНАЕТСЯ(текст, префикс) → булево',
        doc: 'Проверяет, начинается ли строка с префикса.',
        example: 'НАЧИНАЕТСЯ("привет", "при") // истина',
    },
    {
        label: 'ЗАКАНЧИВАЕТСЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЗАКАНЧИВАЕТСЯ(текст, суффикс) → булево',
        doc: 'Проверяет, заканчивается ли строка на суффикс.',
        example: 'ЗАКАНЧИВАЕТСЯ("test.mica", ".mica") // истина',
    },
    {
        label: 'ШАБЛОН', kind: vscode.CompletionItemKind.Function,
        detail: 'ШАБЛОН(текст, регулярка) → булево',
        doc: 'Проверяет совпадение регулярного выражения.',
        example: 'ШАБЛОН("test@test.ru", "[\\w]+@[\\w]+\\.[\\w]+")',
    },
    {
        label: 'СОВПАДЕНИЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'СОВПАДЕНИЯ(текст, регулярка) → список',
        doc: 'Возвращает все совпадения регулярного выражения.',
        example: 'СОВПАДЕНИЯ("abc123", "[0-9]+") // ["123"]',
    },
    {
        label: 'БУКВЫ', kind: vscode.CompletionItemKind.Function,
        detail: 'БУКВЫ(текст) → список',
        doc: 'Разбивает строку на список символов.',
        example: 'БУКВЫ("abc") // ["a","b","c"]',
    },
    {
        label: 'КОД', kind: vscode.CompletionItemKind.Function,
        detail: 'КОД(символ) → целое',
        doc: 'Возвращает Unicode-код символа.',
        example: 'КОД("A") // 65\nКОД("А") // 1040',
    },
    {
        label: 'СИМВОЛ', kind: vscode.CompletionItemKind.Function,
        detail: 'СИМВОЛ(код) → текст',
        doc: 'Возвращает символ по Unicode-коду.',
        example: 'СИМВОЛ(65) // "A"\nСИМВОЛ(1040) // "А"',
    },

    // Функциональные
    {
        label: 'КАРТА', kind: vscode.CompletionItemKind.Function,
        detail: 'КАРТА(функция, список) → список',
        doc: 'Применяет функцию к каждому элементу и возвращает список результатов.',
        example: 'КАРТА(ЛЯМБДА(х): х*2, [1,2,3]) // [2,4,6]',
    },
    {
        label: 'ФИЛЬТР', kind: vscode.CompletionItemKind.Function,
        detail: 'ФИЛЬТР(предикат, список) → список',
        doc: 'Оставляет только элементы, для которых предикат вернул истину.',
        example: 'ФИЛЬТР(ЛЯМБДА(х): х > 5, [3,6,9]) // [6,9]',
    },
    {
        label: 'СВЁРТКА', kind: vscode.CompletionItemKind.Function,
        detail: 'СВЁРТКА(функция, список, начало?) → значение',
        doc: 'Последовательно применяет функцию, накапливая результат.',
        example: 'СВЁРТКА(ЛЯМБДА(а,б): а+б, [1,2,3,4]) // 10',
    },
    {
        label: 'ЛЮБОЙ', kind: vscode.CompletionItemKind.Function,
        detail: 'ЛЮБОЙ(список) → булево',
        doc: 'ИСТИНА если хотя бы один элемент истинен.',
        example: 'ЛЮБОЙ([ЛОЖЬ, ИСТИНА, ЛОЖЬ]) // истина',
    },
    {
        label: 'КАЖДЫЙ', kind: vscode.CompletionItemKind.Function,
        detail: 'КАЖДЫЙ(список) → булево',
        doc: 'ИСТИНА если все элементы истинны.',
        example: 'КАЖДЫЙ([ИСТИНА, ИСТИНА]) // истина',
    },

    // Темпоральные
    {
        label: 'ИСТОРИЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'ИСТОРИЯ(переменная) → список',
        doc: 'Возвращает список всех значений, которые принимала переменная внутри ЛЕТОПИСЬ.',
        example: 'ЛЕТОПИСЬ тест:\n    х = 1; х = 2; х = 3\n    СКАЗАТЬ(ИСТОРИЯ(х)) // [1,2,3]',
    },
    {
        label: 'СОБЫТИЯ', kind: vscode.CompletionItemKind.Function,
        detail: 'СОБЫТИЯ() → список',
        doc: 'Возвращает список меток всех записанных событий (СОБЫТИЕ).',
        example: 'СКАЗАТЬ(СОБЫТИЯ()) // ["старт","ход_1","ход_2"]',
    },

    // Математика
    {
        label: 'КОРЕНЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'КОРЕНЬ(число) → число',
        doc: 'Квадратный корень.',
        example: 'КОРЕНЬ(9) // 3.0',
    },
    {
        label: 'АБС', kind: vscode.CompletionItemKind.Function,
        detail: 'АБС(число) → число',
        doc: 'Абсолютное значение.',
        example: 'АБС(-5) // 5',
    },
    {
        label: 'ОКРУГЛИТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ОКРУГЛИТЬ(число, знаков?) → число',
        doc: 'Округляет число до указанного количества знаков после запятой.',
        example: 'ОКРУГЛИТЬ(3.14159, 2) // 3.14',
    },
    {
        label: 'ПОЛ', kind: vscode.CompletionItemKind.Function,
        detail: 'ПОЛ(число) → целое',
        doc: 'Округление вниз.',
        example: 'ПОЛ(3.9) // 3',
    },
    {
        label: 'ПОТОЛОК', kind: vscode.CompletionItemKind.Function,
        detail: 'ПОТОЛОК(число) → целое',
        doc: 'Округление вверх.',
        example: 'ПОТОЛОК(3.1) // 4',
    },

    // Случайность
    {
        label: 'СЛУЧАЙНОЕ', kind: vscode.CompletionItemKind.Function,
        detail: 'СЛУЧАЙНОЕ(мин, макс) → целое',
        doc: 'Случайное целое число в диапазоне [мин, макс] включительно.',
        example: 'СЛУЧАЙНОЕ(1, 6) // бросок кубика d6',
    },
    {
        label: 'СЛУЧАЙНЫЙ', kind: vscode.CompletionItemKind.Function,
        detail: 'СЛУЧАЙНЫЙ(список) → элемент',
        doc: 'Случайный элемент из списка.',
        example: 'СЛУЧАЙНЫЙ(["красный","синий","зелёный"])',
    },
    {
        label: 'ПЕРЕМЕШАТЬ', kind: vscode.CompletionItemKind.Function,
        detail: 'ПЕРЕМЕШАТЬ(список) → список',
        doc: 'Возвращает перемешанную копию списка.',
        example: 'ПЕРЕМЕШАТЬ([1,2,3,4,5])',
    },

    // Системные
    {
        label: 'ВЫХОД', kind: vscode.CompletionItemKind.Function,
        detail: 'ВЫХОД(код?) → (не возвращает)',
        doc: 'Завершает программу с кодом выхода (0 = успех).',
        example: 'ВЫХОД(0)',
    },
];

const KEYWORDS: string[] = [
    'ЛЕТОПИСЬ', 'СОБЫТИЕ', 'РИТУАЛ', 'ПОКУДА', 'АЩЕ', 'ИНАЧЕ',
    'ВЕРНУТЬСЯ_К', 'ВЕРНУТЬ', 'ДЛЯ', 'В', 'ПРОБОВАТЬ', 'ПОЙМАТЬ',
    'НАКОНЕЦ', 'ПОДКЛЮЧИТЬ', 'КАК', 'ИЗ', 'ЛЯМБДА', 'ВЕТКА',
    'СЛИТЬ_ВЕТКИ', 'ГЛОБАЛЬНАЯ', 'И', 'ИЛИ', 'НЕ', 'СОДЕРЖИТСЯ',
    'ИСТИНА', 'ЛОЖЬ', 'НИЧТО', 'ПРЕРВАТЬ', 'ДАЛЕЕ',
];

// ══════════════════════════════════════════════════════════════
//  Утилиты
// ══════════════════════════════════════════════════════════════

function getConfig(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration('mica');
}

async function findMicaInterpreter(): Promise<string | null> {
    const cfg = getConfig();
    const explicit = cfg.get<string>('interpreterPath', '');
    if (explicit && fs.existsSync(explicit)) { return explicit; }

    // Ищем mica.py рядом с открытым файлом
    const editor = vscode.window.activeTextEditor;
    if (editor) {
        const dir = path.dirname(editor.document.fileName);
        const candidates = [
            path.join(dir, 'mica.py'),
            path.join(dir, '..', 'mica.py'),
            path.join(dir, '../../', 'mica.py'),
        ];
        for (const c of candidates) {
            if (fs.existsSync(c)) { return c; }
        }
    }

    // Ищем в PATH
    return new Promise(resolve => {
        cp.exec('which mica 2>/dev/null || where mica 2>nul', (err, out) => {
            const p = out.trim();
            resolve(p && fs.existsSync(p) ? p : null);
        });
    });
}

function buildRunCommand(micaPath: string, filePath: string): { cmd: string; args: string[] } {
    const python = getConfig().get<string>('pythonPath', 'python3');

    if (micaPath.endsWith('.py')) {
        return { cmd: python, args: [micaPath, filePath] };
    }
    return { cmd: micaPath, args: [filePath] };
}

// ══════════════════════════════════════════════════════════════
//  Провайдер автодополнения
// ══════════════════════════════════════════════════════════════

class MicaCompletionProvider implements vscode.CompletionItemProvider {
    provideCompletionItems(
        document: vscode.TextDocument,
        position: vscode.Position
    ): vscode.CompletionItem[] {
        const items: vscode.CompletionItem[] = [];
        const linePrefix = document.lineAt(position).text.slice(0, position.character);

        // Не предлагаем автодополнение внутри комментариев
        if (linePrefix.trimStart().startsWith('//')) { return []; }

        // Встроенные функции
        for (const bi of BUILTINS) {
            const item = new vscode.CompletionItem(bi.label, bi.kind);
            item.detail = bi.detail;
            item.documentation = new vscode.MarkdownString(
                `**${bi.label}**\n\n${bi.doc}` +
                (bi.example ? `\n\n**Пример:**\n\`\`\`mica\n${bi.example}\n\`\`\`` : '')
            );
            item.insertText = new vscode.SnippetString(
                bi.label.endsWith(')') ? bi.label : `${bi.label}($1)$0`
            );
            items.push(item);
        }

        // Ключевые слова
        for (const kw of KEYWORDS) {
            const item = new vscode.CompletionItem(kw, vscode.CompletionItemKind.Keyword);
            item.detail = `Ключевое слово MICA`;
            items.push(item);
        }

        // Переменные из текущего документа (простая эвристика)
        const text = document.getText();
        const varPattern = /^([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*=/gm;
        const seen = new Set<string>();
        let m: RegExpExecArray | null;
        while ((m = varPattern.exec(text)) !== null) {
            const name = m[1];
            if (!seen.has(name) && !KEYWORDS.includes(name)) {
                seen.add(name);
                const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Variable);
                item.detail = 'Переменная';
                items.push(item);
            }
        }

        // Ритуалы из текущего документа
        const ritualPattern = /^РИТУАЛ\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(/gm;
        while ((m = ritualPattern.exec(text)) !== null) {
            const name = m[1];
            if (!seen.has(name)) {
                seen.add(name);
                const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Function);
                item.detail = 'Ритуал (определён в этом файле)';
                items.push(item);
            }
        }

        return items;
    }
}

// ══════════════════════════════════════════════════════════════
//  Провайдер подсказок при наведении
// ══════════════════════════════════════════════════════════════

class MicaHoverProvider implements vscode.HoverProvider {
    private readonly docs: Map<string, BuiltinDoc>;

    constructor() {
        this.docs = new Map(BUILTINS.map(b => [b.label, b]));
    }

    provideHover(
        document: vscode.TextDocument,
        position: vscode.Position
    ): vscode.Hover | null {
        const range = document.getWordRangeAtPosition(
            position,
            /[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*/
        );
        if (!range) { return null; }

        const word = document.getText(range);
        const bi = this.docs.get(word);

        if (bi) {
            const md = new vscode.MarkdownString();
            md.appendMarkdown(`### ${bi.label}\n\n`);
            md.appendCodeblock(`${bi.detail}`, 'mica');
            md.appendMarkdown(`\n${bi.doc}\n`);
            if (bi.example) {
                md.appendMarkdown('\n**Пример:**\n');
                md.appendCodeblock(bi.example, 'mica');
            }
            return new vscode.Hover(md, range);
        }

        // Подсказки для ключевых слов
        const kwHelp: Record<string, string> = {
            'ЛЕТОПИСЬ':    '**ЛЕТОПИСЬ** — блок с отслеживанием истории переменных. Внутри работают СОБЫТИЕ, ВЕРНУТЬСЯ_К, ИСТОРИЯ.',
            'СОБЫТИЕ':     '**СОБЫТИЕ "метка":** — создаёт именованный снимок состояния. Можно откатиться через ВЕРНУТЬСЯ_К.',
            'ВЕРНУТЬСЯ_К': '**ВЕРНУТЬСЯ_К "метка"** — откат программы к состоянию в момент СОБЫТИЯ.',
            'РИТУАЛ':      '**РИТУАЛ имя(параметры):** — объявление функции. Поддерживает параметры по умолчанию.',
            'ЛЯМБДА':      '**ЛЯМБДА(параметры): выражение** — анонимная функция.',
            'ВЕТКА':       '**ВЕТКА имя:** — изолированный таймлайн с независимым окружением. Результаты доступны через `ветка.переменная`.',
            'СЛИТЬ_ВЕТКИ': '**СЛИТЬ_ВЕТКИ имя1, имя2** — копирует переменные из веток в текущее окружение.',
            'ПОКУДА':      '**ПОКУДА условие:** — цикл while. Лимит: 1 000 000 итераций.',
            'АЩЕ':         '**АЩЕ условие:** — условный оператор. Поддерживает ИНАЧЕ АЩЕ (elif).',
            'ПРОБОВАТЬ':   '**ПРОБОВАТЬ: ... ПОЙМАТЬ переменная: ... НАКОНЕЦ: ...** — обработка ошибок.',
            'ПОДКЛЮЧИТЬ':  '**ПОДКЛЮЧИТЬ "модуль"** — импорт. Формы: КАК псевдоним, ИЗ "модуль" имя.',
            'ГЛОБАЛЬНАЯ':  '**ГЛОБАЛЬНАЯ имя** — объявить переменную как глобальную внутри ритуала.',
            'ИСТИНА':      '**ИСТИНА** — булево значение истина (true).',
            'ЛОЖЬ':        '**ЛОЖЬ** — булево значение ложь (false).',
            'НИЧТО':       '**НИЧТО** — пустое значение (null/None).',
            'ПРЕРВАТЬ':    '**ПРЕРВАТЬ** — выход из цикла (break).',
            'ДАЛЕЕ':       '**ДАЛЕЕ** — переход к следующей итерации (continue).',
            'ВЕРНУТЬ':     '**ВЕРНУТЬ значение** — вернуть значение из ритуала.',
            'В':           '**В** — оператор принадлежности: `"яблоко" В список`',
        };

        if (kwHelp[word]) {
            const md = new vscode.MarkdownString(kwHelp[word]);
            md.isTrusted = true;
            return new vscode.Hover(md, range);
        }

        return null;
    }
}

// ══════════════════════════════════════════════════════════════
//  Провайдер определений (Go to Definition)
// ══════════════════════════════════════════════════════════════

class MicaDefinitionProvider implements vscode.DefinitionProvider {
    provideDefinition(
        document: vscode.TextDocument,
        position: vscode.Position
    ): vscode.Location | null {
        const range = document.getWordRangeAtPosition(
            position,
            /[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*/
        );
        if (!range) { return null; }
        const word = document.getText(range);

        const text = document.getText();
        const pattern = new RegExp(`^РИТУАЛ\\s+${word}\\s*\\(`, 'm');
        const m = pattern.exec(text);
        if (m) {
            const offset = m.index;
            const defPos = document.positionAt(offset);
            return new vscode.Location(document.uri, defPos);
        }
        return null;
    }
}

// ══════════════════════════════════════════════════════════════
//  Диагностика (подчёркивание ошибок)
// ══════════════════════════════════════════════════════════════

class MicaDiagnosticsProvider {
    private collection: vscode.DiagnosticCollection;
    private timeout: NodeJS.Timeout | null = null;

    constructor() {
        this.collection = vscode.languages.createDiagnosticCollection('mica');
    }

    scheduleCheck(document: vscode.TextDocument) {
        if (!getConfig().get('enableDiagnostics', true)) { return; }
        if (document.languageId !== 'mica') { return; }

        if (this.timeout) { clearTimeout(this.timeout); }
        const delay = getConfig().get<number>('diagnosticsDelay', 500);

        this.timeout = setTimeout(() => {
            this.check(document);
        }, delay);
    }

    private async check(document: vscode.TextDocument) {
        const micaPath = await findMicaInterpreter();
        if (!micaPath) { return; }

        const python = getConfig().get<string>('pythonPath', 'python3');
        const args = micaPath.endsWith('.py')
            ? [micaPath, '--tokens', document.fileName]
            : [document.fileName];
        const cmd = micaPath.endsWith('.py') ? python : micaPath;

        cp.execFile(cmd, args, { encoding: 'utf8' }, (err, stdout, stderr) => {
            const diags: vscode.Diagnostic[] = [];

            if (err && stderr) {
                // Парсим сообщение MICA об ошибке: "(строка N)"
                const lineMatch = /\(строка (\d+)\)/.exec(stderr);
                const msgMatch = /║\s+(.+)/.exec(stderr);
                if (lineMatch && msgMatch) {
                    const line = parseInt(lineMatch[1]) - 1;
                    const msg  = msgMatch[1].trim();
                    const dRange = new vscode.Range(
                        new vscode.Position(line, 0),
                        new vscode.Position(line, 1000)
                    );
                    diags.push(new vscode.Diagnostic(
                        dRange, msg, vscode.DiagnosticSeverity.Error
                    ));
                }
            }

            this.collection.set(document.uri, diags);
        });
    }

    delete(uri: vscode.Uri) {
        this.collection.delete(uri);
    }

    dispose() {
        this.collection.dispose();
    }
}

// ══════════════════════════════════════════════════════════════
//  Строка состояния
// ══════════════════════════════════════════════════════════════

class MicaStatusBar {
    private item: vscode.StatusBarItem;

    constructor() {
        this.item = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Left, 100
        );
        this.item.command = 'mica.run';
        this.item.tooltip = 'Запустить MICA (F5)';
    }

    show(fileName: string) {
        this.item.text = `$(play) MICA: ${path.basename(fileName)}`;
        this.item.show();
    }

    setRunning() {
        this.item.text = `$(loading~spin) Выполняется...`;
    }

    setDone(ms: number) {
        this.item.text = `$(check) Готово (${ms}мс) — нажмите для повтора`;
        this.item.command = 'mica.run';
    }

    hide() {
        this.item.hide();
    }

    dispose() {
        this.item.dispose();
    }
}

// ══════════════════════════════════════════════════════════════
//  Команды
// ══════════════════════════════════════════════════════════════

let outputChannel: vscode.OutputChannel;
let terminal: vscode.Terminal | null = null;
let statusBar: MicaStatusBar;

async function runMicaFile(uri?: vscode.Uri) {
    const editor = vscode.window.activeTextEditor;
    const filePath = uri?.fsPath ?? editor?.document.fileName;

    if (!filePath || !filePath.endsWith('.mica')) {
        vscode.window.showWarningMessage('Откройте файл .mica для запуска');
        return;
    }

    // Сохраняем файл перед запуском
    if (editor?.document.isDirty) {
        await editor.document.save();
    }

    const micaPath = await findMicaInterpreter();
    if (!micaPath) {
        const action = await vscode.window.showErrorMessage(
            'Интерпретатор MICA не найден. Укажите путь в настройках.',
            'Открыть настройки', 'Отмена'
        );
        if (action === 'Открыть настройки') {
            vscode.commands.executeCommand(
                'workbench.action.openSettings', 'mica.interpreterPath'
            );
        }
        return;
    }

    const { cmd, args } = buildRunCommand(micaPath, filePath);
    const inTerminal = getConfig().get<boolean>('runInTerminal', true);

    statusBar.setRunning();
    const start = Date.now();

    if (inTerminal) {
        // Запуск в терминале (интерактивный — можно вводить данные)
        if (!terminal || terminal.exitStatus !== undefined) {
            terminal = vscode.window.createTerminal({
                name: 'MICA',
                message: '─── MICA Runner ───',
            });
        }
        terminal.show(true);
        terminal.sendText(`${cmd} ${args.map(a => `"${a}"`).join(' ')}`);
        statusBar.setDone(Date.now() - start);
    } else {
        // Запуск в панели вывода
        if (getConfig().get<boolean>('clearOutputBeforeRun', true)) {
            outputChannel.clear();
        }
        outputChannel.show(true);
        outputChannel.appendLine(
            `▶ ${path.basename(filePath)} [${new Date().toLocaleTimeString()}]`
        );
        outputChannel.appendLine('─'.repeat(50));

        cp.execFile(cmd, args, { encoding: 'utf8' }, (err, stdout, stderr) => {
            if (stdout) { outputChannel.append(stdout); }
            if (stderr) { outputChannel.append(stderr); }
            const elapsed = Date.now() - start;
            outputChannel.appendLine('─'.repeat(50));
            outputChannel.appendLine(
                err
                    ? `✗ Ошибка (${elapsed}мс)`
                    : `✓ Завершено (${elapsed}мс)`
            );
            statusBar.setDone(elapsed);
        });
    }
}

async function runMicaRepl() {
    const micaPath = await findMicaInterpreter();
    if (!micaPath) {
        vscode.window.showErrorMessage('Интерпретатор MICA не найден');
        return;
    }
    const python = getConfig().get<string>('pythonPath', 'python3');
    const replCmd = micaPath.endsWith('.py')
        ? `${python} "${micaPath}" --repl`
        : `"${micaPath}" --repl`;

    const t = vscode.window.createTerminal({ name: 'MICA REPL' });
    t.show();
    t.sendText(replCmd);
}

async function showTokens() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'mica') {
        vscode.window.showWarningMessage('Откройте файл .mica');
        return;
    }

    const micaPath = await findMicaInterpreter();
    if (!micaPath) { return; }
    const python = getConfig().get<string>('pythonPath', 'python3');
    const args = micaPath.endsWith('.py')
        ? [micaPath, '--tokens', editor.document.fileName]
        : ['--tokens', editor.document.fileName];
    const cmd = micaPath.endsWith('.py') ? python : micaPath;

    cp.execFile(cmd, args, { encoding: 'utf8' }, (err, stdout, stderr) => {
        const doc = stdout || stderr || 'Нет вывода';
        vscode.workspace.openTextDocument({
            content: `// Токены: ${path.basename(editor.document.fileName)}\n\n${doc}`,
            language: 'plaintext',
        }).then(d => vscode.window.showTextDocument(d, vscode.ViewColumn.Beside));
    });
}

async function showAst() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'mica') {
        vscode.window.showWarningMessage('Откройте файл .mica');
        return;
    }

    const micaPath = await findMicaInterpreter();
    if (!micaPath) { return; }
    const python = getConfig().get<string>('pythonPath', 'python3');
    const args = micaPath.endsWith('.py')
        ? [micaPath, '--ast', editor.document.fileName]
        : ['--ast', editor.document.fileName];
    const cmd = micaPath.endsWith('.py') ? python : micaPath;

    cp.execFile(cmd, args, { encoding: 'utf8' }, (err, stdout, stderr) => {
        const doc = stdout || stderr || 'Нет вывода';
        vscode.workspace.openTextDocument({
            content: `// AST: ${path.basename(editor.document.fileName)}\n\n${doc}`,
            language: 'plaintext',
        }).then(d => vscode.window.showTextDocument(d, vscode.ViewColumn.Beside));
    });
}

async function selectInterpreter() {
    const result = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: {
            'Python файлы': ['py'],
            'Исполняемые': [''],
        },
        title: 'Выберите mica.py или исполняемый файл mica',
    });
    if (result && result[0]) {
        await vscode.workspace.getConfiguration('mica').update(
            'interpreterPath',
            result[0].fsPath,
            vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(
            `Интерпретатор MICA: ${result[0].fsPath}`
        );
    }
}

// ══════════════════════════════════════════════════════════════
//  Провайдер форматирования (базовый)
// ══════════════════════════════════════════════════════════════

class MicaDocumentFormatter implements vscode.DocumentFormattingEditProvider {
    provideDocumentFormattingEdits(
        document: vscode.TextDocument,
        options: vscode.FormattingOptions
    ): vscode.TextEdit[] {
        const edits: vscode.TextEdit[] = [];
        const text  = document.getText();
        const lines = text.split('\n');
        const indent = options.insertSpaces
            ? ' '.repeat(options.tabSize)
            : '\t';

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            // Убираем trailing whitespace
            const trimmed = line.trimEnd();
            if (trimmed !== line) {
                edits.push(vscode.TextEdit.replace(
                    new vscode.Range(i, trimmed.length, i, line.length),
                    ''
                ));
            }
        }
        return edits;
    }
}

// ══════════════════════════════════════════════════════════════
//  Точка входа
// ══════════════════════════════════════════════════════════════

export function activate(context: vscode.ExtensionContext) {
    console.log('MICA Language Extension активирован');

    outputChannel = vscode.window.createOutputChannel('MICA');
    statusBar     = new MicaStatusBar();
    const diagnostics = new MicaDiagnosticsProvider();

    const selector: vscode.DocumentSelector = { language: 'mica' };

    // Регистрация провайдеров
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            selector,
            new MicaCompletionProvider(),
            ...['А','Б','В','Г','Д','Е','Ж','З','И','К','Л','М','Н','О','П',
                'Р','С','Т','У','Ф','Х','Ц','Ч','Ш','Щ','Э','Ю','Я',
                'a','b','c','d','f','g','h','i','l','m','n','p','r','s','t','u','v','w']
        ),
        vscode.languages.registerHoverProvider(selector, new MicaHoverProvider()),
        vscode.languages.registerDefinitionProvider(selector, new MicaDefinitionProvider()),
        vscode.languages.registerDocumentFormattingEditProvider(
            selector, new MicaDocumentFormatter()
        ),
    );

    // Регистрация команд
    context.subscriptions.push(
        vscode.commands.registerCommand('mica.run',              runMicaFile),
        vscode.commands.registerCommand('mica.runRepl',          runMicaRepl),
        vscode.commands.registerCommand('mica.showTokens',       showTokens),
        vscode.commands.registerCommand('mica.showAst',          showAst),
        vscode.commands.registerCommand('mica.selectInterpreter',selectInterpreter),
    );

    // Автодиагностика при изменении
    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument(e => {
            diagnostics.scheduleCheck(e.document);
        }),
        vscode.workspace.onDidOpenTextDocument(doc => {
            diagnostics.scheduleCheck(doc);
            if (doc.languageId === 'mica') {
                statusBar.show(doc.fileName);
            }
        }),
        vscode.workspace.onDidCloseTextDocument(doc => {
            if (doc.languageId === 'mica') {
                diagnostics.delete(doc.uri);
            }
        }),
    );

    // Строка состояния для текущего файла
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor?.document.languageId === 'mica') {
                statusBar.show(editor.document.fileName);
            } else {
                statusBar.hide();
            }
        }),
    );

    // Показываем статус если уже открыт .mica файл
    const active = vscode.window.activeTextEditor;
    if (active?.document.languageId === 'mica') {
        statusBar.show(active.document.fileName);
        diagnostics.scheduleCheck(active.document);
    }

    context.subscriptions.push(outputChannel, statusBar, diagnostics);

    // Приветственное сообщение при первом запуске
    const isFirst = context.globalState.get('mica.firstRun', true);
    if (isFirst) {
        context.globalState.update('mica.firstRun', false);
        vscode.window.showInformationMessage(
            'MICA Language Extension активирован! Нажмите F5 для запуска .mica файлов.',
            'Настройки', 'Открыть REPL'
        ).then(action => {
            if (action === 'Настройки') {
                vscode.commands.executeCommand(
                    'workbench.action.openSettings', 'mica'
                );
            } else if (action === 'Открыть REPL') {
                vscode.commands.executeCommand('mica.runRepl');
            }
        });
    }
}

export function deactivate() {
    terminal?.dispose();
}
