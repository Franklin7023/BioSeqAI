from collections import Counter
from collections.abc import Iterator
from io import StringIO
from string import ascii_lowercase, ascii_uppercase

from Bio.Data.IUPACData import ambiguous_dna_letters, ambiguous_rna_letters

from app.sequences.schemas import (
    BaseComposition,
    InvalidRecord,
    Molecule,
    SequenceBatch,
    SequenceIssue,
    SequenceRecord,
    SequenceStatistics,
    ValidRecord,
)

ACCEPTED_BASES = frozenset(ambiguous_dna_letters + ambiguous_rna_letters)
NORMALIZE = str.maketrans(ascii_lowercase, ascii_uppercase, " \t\r\n")


class SequenceInputError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def fasta_records(text: str, max_records: int) -> Iterator[tuple[str, str]]:
    name: str | None = None
    sequence_lines: list[str] = []
    record_count = 0
    for raw_line in StringIO(text, newline=None):
        line = raw_line.strip(" \t\n")
        if not line:
            continue
        if line.startswith(">"):
            if name is not None:
                yield name, "".join(sequence_lines)
            record_count += 1
            if record_count > max_records:
                raise SequenceInputError(
                    "TOO_MANY_RECORDS", f"每次最多可分析 {max_records} 条记录。"
                )
            name = line[1:].strip()
            sequence_lines = []
        elif name is None:
            raise SequenceInputError("INVALID_FASTA", "FASTA 的第一条记录应以 > 开头的标题行开始。")
        else:
            sequence_lines.append(line)
    if name is None:
        raise SequenceInputError("EMPTY_INPUT", "请提供至少一条 FASTA 记录。")
    yield name, "".join(sequence_lines)


def invalid_bases(sequence: str) -> SequenceIssue | None:
    sample = []
    count = 0
    for position, symbol in enumerate(sequence, start=1):
        if symbol in ACCEPTED_BASES:
            continue
        count += 1
        if len(sample) < 5:
            sample.append(f"第 {position} 位 {symbol!r}")
    if not count:
        return None
    suffix = "等" if count > len(sample) else ""
    return SequenceIssue(
        code="INVALID_BASES",
        message=f"发现 {count} 个非法字符（{'、'.join(sample)}{suffix}）。位置按去除空白后的序列计算。",
    )


def calculate_statistics(sequence: str, molecule: Molecule | None) -> SequenceStatistics:
    counts = Counter(sequence)
    canonical_bases = {None: "ACG", "DNA": "ACGT", "RNA": "ACGU"}[molecule]
    canonical_count = sum(counts[symbol] for symbol in canonical_bases)
    gc_count = counts["G"] + counts["C"]
    unknown_count = counts["N"]
    symbols = canonical_bases + "N"
    symbols += "".join(sorted(counts.keys() - set(symbols)))
    length = len(sequence)
    return SequenceStatistics(
        length=length,
        canonical_count=canonical_count,
        unknown_count=unknown_count,
        other_ambiguity_count=length - canonical_count - unknown_count,
        gc_fraction=gc_count / canonical_count if canonical_count else None,
        at_or_au_fraction=(
            (canonical_count - gc_count) / canonical_count if canonical_count and molecule else None
        ),
        composition=[
            BaseComposition(symbol=symbol, count=counts[symbol], fraction=counts[symbol] / length)
            for symbol in symbols
        ],
    )


def analyze_record(
    index: int, name: str, raw: str, requested_molecule: Molecule | None, max_length: int
) -> SequenceRecord:
    sequence = raw.translate(NORMALIZE)
    issues = []
    if not name:
        name = f"记录 {index}"
        issues.append(SequenceIssue(code="EMPTY_HEADER", message="FASTA 标题行缺少序列名称。"))

    if not sequence:
        issues.append(SequenceIssue(code="EMPTY_SEQUENCE", message="序列为空，请补充碱基。"))
    elif len(sequence) > max_length:
        issues.append(
            SequenceIssue(
                code="SEQUENCE_TOO_LONG",
                message=f"当前序列长 {len(sequence)} nt，单条记录最多支持 {max_length} nt。",
            )
        )
    else:
        issue = invalid_bases(sequence)
        if issue:
            issues.append(issue)

    molecule: Molecule | None = None
    if not issues:
        has_t, has_u = "T" in sequence, "U" in sequence
        if has_t and has_u:
            issues.append(
                SequenceIssue(code="MIXED_T_U", message="同一条序列同时含 T 和 U，请检查输入类型。")
            )
        else:
            molecule = "DNA" if has_t else "RNA" if has_u else None
            if requested_molecule and molecule and molecule != requested_molecule:
                issues.append(
                    SequenceIssue(
                        code="MOLECULE_CONFLICT",
                        message=f"序列中的碱基对应 {molecule}，与指定的 {requested_molecule} 类型冲突。",
                    )
                )

    if issues:
        return InvalidRecord(index=index, name=name, issues=issues)
    molecule = requested_molecule or molecule
    return ValidRecord(
        index=index,
        name=name,
        molecule=molecule,
        sequence=sequence,
        statistics=calculate_statistics(sequence, molecule),
    )


def analyze_sequences(
    text: str,
    *,
    max_length: int,
    max_records: int,
    requested_molecule: Molecule | None = None,
    require_fasta: bool = False,
) -> SequenceBatch:
    text = text.removeprefix("\ufeff")
    if not text.strip(" \t\r\n"):
        raise SequenceInputError("EMPTY_INPUT", "请粘贴序列或选择包含序列的 FASTA 文件。")

    is_fasta = require_fasta or any(
        line.lstrip(" \t").startswith(">") for line in StringIO(text, newline=None)
    )
    sources = fasta_records(text, max_records) if is_fasta else iter([("粘贴序列", text)])
    return SequenceBatch(
        input_format="fasta" if is_fasta else "plain",
        records=[
            analyze_record(index, name, raw, requested_molecule, max_length)
            for index, (name, raw) in enumerate(sources, start=1)
        ],
    )
