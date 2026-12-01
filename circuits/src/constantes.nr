// Constantes de domínio (seção 5.2 do CLAUDE.md).
// Decisão no ADR 0022. Os mesmos valores estão em nucleo/src/constantes.ts, e
// nucleo/test/constantes.test.ts falha se os dois lados divergirem.
// Não mudar depois da primeira foto publicada: as impressões registradas deixariam de valer.
// Domínios diferentes impedem que uma impressão sirva de nullifier e vice-versa.

pub global DOM_IMPRESSAO: Field = 1;
pub global DOM_NULLIFIER: Field = 2;

pub global PROFUNDIDADE: u32 = 8;
