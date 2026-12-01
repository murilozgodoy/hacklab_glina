// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Cadeados e raízes das fotos do Hacklab Glina 2026, desafio D-5 (FICTÍCIO, só rede de teste)
/// @notice Cada investidor pendura aqui, uma vez, a impressão do seu cadeado:
///         `impressao = Poseidon2(DOM_IMPRESSAO, segredo)`, calculada no aparelho dele. Pela impressão
///         ninguém descobre o segredo. A gestora (ADMIN) publica a raiz de cada foto "cadeado -> saldo".
///         O comprovante mostra que quem o gerou conhece o segredo de um cadeado que está numa foto publicada.
/// @dev Seções 4.4, 5.2 e 6.1 do CLAUDE.md e ADR 0023. O contrato não calcula Poseidon e não conhece o
///      CotaToken: só guarda impressões e raízes. As assinaturas dos eventos, de `raizDe` e de
///      `ultimoSnapshot` são a interface fixa da seção 6.1: não mudar sem atualizar o CLAUDE.md e avisar o time.
contract Cadeados is AccessControl {
    /// Quem publica as raízes e administra os papéis. É o papel administrador padrão do OpenZeppelin (0x00).
    bytes32 public constant ADMIN = DEFAULT_ADMIN_ROLE;

    /// Módulo do campo escalar do BN254 (o `Field` do Noir). Impressão e raiz precisam ser menores que ele;
    /// senão o circuito nunca as alcança e o snapshot recusaria a foto inteira.
    uint256 public constant MODULO_BN254 =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    /// A árvore tem profundidade fixa 8: cabem no máximo 256 cadeados numa foto.
    uint32 public constant MAX_FOLHAS = 256;

    struct Raiz {
        bytes32 raiz;
        uint64 bloco;
        uint32 nFolhas;
    }

    /// Impressão atual do cadeado de cada carteira. Zero quer dizer "sem cadeado".
    mapping(address carteira => bytes32 impressao) public impressaoDe;

    /// Toda impressão que já foi registrada, por qualquer carteira, inclusive as trocadas. Nunca volta a ser livre.
    mapping(bytes32 impressao => bool) public impressaoUsada;

    mapping(uint64 snapshotId => Raiz) private _raizes;
    uint64 private _ultimoSnapshot;

    // Eventos da seção 6.1.
    event CadeadoRegistrado(address indexed carteira, bytes32 impressao);
    event CadeadoTrocado(address indexed carteira, bytes32 antiga, bytes32 nova);
    event RaizPublicada(uint64 indexed snapshotId, bytes32 raiz, uint64 bloco, uint32 nFolhas);

    error CarteiraInvalida();
    error ImpressaoZero();
    error ImpressaoForaDoCampo(bytes32 impressao);
    error ImpressaoJaUsada(bytes32 impressao);
    error CadeadoJaRegistrado(address carteira);
    error SemCadeado(address carteira);
    error RaizJaPublicada(uint64 snapshotId);
    error SnapshotForaDeOrdem(uint64 snapshotId, uint64 esperado);
    error RaizZero();
    error RaizForaDoCampo(bytes32 raiz);
    error NumeroDeFolhasInvalido(uint32 nFolhas);
    error BlocoNaoPassado(uint64 bloco, uint256 blocoAtual);
    error BlocoAnteriorAoDaUltimaFoto(uint64 bloco, uint64 blocoDaUltimaFoto);

    constructor(address admin) {
        if (admin == address(0)) revert CarteiraInvalida();
        _grantRole(ADMIN, admin);
    }

    // ------------------------------------------------------------------ cadeados

    /// @notice A própria carteira pendura o seu cadeado. Uma vez só; para mudar, use `trocarCadeado`.
    /// @dev Recusa impressão zero, fora do campo do BN254 ou já usada por qualquer carteira.
    ///      Corrida pela impressão (front-running): a impressão viaja à vista na transação pendente. Um estranho
    ///      pode copiá-la e registrá-la antes, na carteira dele. Ele não ganha nada, porque não conhece o segredo
    ///      e não consegue gerar comprovante com ela. Mas a transação da carteira é recusada com
    ///      `ImpressaoJaUsada`, e ela precisa gerar um segredo novo e tentar de novo. O mesmo vale para
    ///      `trocarCadeado`.
    function registrar(bytes32 impressao) external {
        address carteira = _msgSender();
        if (impressaoDe[carteira] != bytes32(0)) revert CadeadoJaRegistrado(carteira);
        _marcarComoUsada(impressao);
        impressaoDe[carteira] = impressao;
        emit CadeadoRegistrado(carteira, impressao);
    }

    /// @notice Para quem perdeu o segredo. A impressão antiga sai das próximas fotos e nunca mais é aceita.
    /// @dev Mesmas recusas do `registrar`. A carteira precisa já ter um cadeado.
    ///      Vale a mesma observação do `registrar` sobre a corrida pela impressão: se um estranho copiar a
    ///      transação pendente e usar a impressão nova antes, ele não ganha nada, mas a carteira precisa gerar
    ///      outro segredo e tentar de novo. Enquanto isso, o cadeado antigo continua valendo.
    function trocarCadeado(bytes32 nova) external {
        address carteira = _msgSender();
        bytes32 antiga = impressaoDe[carteira];
        if (antiga == bytes32(0)) revert SemCadeado(carteira);
        _marcarComoUsada(nova);
        impressaoDe[carteira] = nova;
        emit CadeadoTrocado(carteira, antiga, nova);
    }

    function _marcarComoUsada(bytes32 impressao) private {
        if (impressao == bytes32(0)) revert ImpressaoZero();
        if (uint256(impressao) >= MODULO_BN254) revert ImpressaoForaDoCampo(impressao);
        if (impressaoUsada[impressao]) revert ImpressaoJaUsada(impressao);
        impressaoUsada[impressao] = true;
    }

    // ------------------------------------------------------------------ raízes das fotos

    /// @notice Publica a raiz da foto `snapshotId`, tirada no bloco `bloco`, com `nFolhas` cadeados.
    ///         Uma foto publicada nunca é corrigida nem sobrescrita. Se saiu errada, ela continua no histórico e
    ///         o conserto é publicar a foto seguinte (o próximo `snapshotId`, que pode ser do mesmo bloco) para
    ///         substituí-la. O contrato não marca a foto errada: quem lê é que passa a usar a mais nova.
    /// @dev Só o ADMIN. As fotos são 1, 2, 3, ... sem lacuna e sem voltar atrás; uma raiz publicada nunca muda.
    ///      A raiz é um elemento do campo, diferente de zero (zero em `raizDe` quer dizer "não publicada").
    ///      O bloco da foto precisa já ter passado e, a partir da foto 2, ser maior ou igual ao da foto anterior
    ///      (duas fotos no mesmo bloco são aceitas).
    ///      O contrato não tem como saber se um bloco já é definitivo (finalizado): só confere que ele passou.
    ///      Quem monta a foto fora da blockchain (o script do snapshot) precisa usar um bloco finalizado; senão,
    ///      uma reorganização da rede pode deixar publicada, para sempre, a raiz de saldos que deixaram de existir.
    function publicarRaiz(uint64 snapshotId, bytes32 raiz, uint64 bloco, uint32 nFolhas) external onlyRole(ADMIN) {
        if (_raizes[snapshotId].raiz != bytes32(0)) revert RaizJaPublicada(snapshotId);
        uint64 esperado = _ultimoSnapshot + 1;
        if (snapshotId != esperado) revert SnapshotForaDeOrdem(snapshotId, esperado);
        if (raiz == bytes32(0)) revert RaizZero();
        if (uint256(raiz) >= MODULO_BN254) revert RaizForaDoCampo(raiz);
        if (nFolhas == 0 || nFolhas > MAX_FOLHAS) revert NumeroDeFolhasInvalido(nFolhas);
        if (bloco >= block.number) revert BlocoNaoPassado(bloco, block.number);
        // Para a foto 1 não há anterior: `_raizes[0]` nunca é escrito, o bloco lido é zero e nada é recusado aqui.
        uint64 blocoDaUltimaFoto = _raizes[_ultimoSnapshot].bloco;
        if (bloco < blocoDaUltimaFoto) revert BlocoAnteriorAoDaUltimaFoto(bloco, blocoDaUltimaFoto);

        _raizes[snapshotId] = Raiz({raiz: raiz, bloco: bloco, nFolhas: nFolhas});
        _ultimoSnapshot = snapshotId;
        emit RaizPublicada(snapshotId, raiz, bloco, nFolhas);
    }

    /// @notice Raiz, bloco e número de folhas da foto. Tudo zero se a foto não foi publicada. Nunca reverte.
    function raizDe(uint64 snapshotId) external view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas) {
        Raiz storage r = _raizes[snapshotId];
        return (r.raiz, r.bloco, r.nFolhas);
    }

    /// @notice Número da última foto publicada; zero se nenhuma foi publicada.
    function ultimoSnapshot() external view returns (uint64) {
        return _ultimoSnapshot;
    }
}
