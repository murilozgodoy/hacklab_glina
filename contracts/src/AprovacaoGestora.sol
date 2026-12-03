// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// Parte do Cadeados que este contrato consulta.
interface ICadeadosRegistro {
    function impressaoUsada(bytes32 impressao) external view returns (bool);
}

/// @title Aprovação dos cadeados pela gestora, Hacklab Glina 2026, desafio D-5 (FICTÍCIO, só rede de teste)
/// @notice A gestora conhece o cliente (cadastro, KYC) fora da blockchain. Quando o cadastro está em ordem,
///         ela aprova aqui a impressão do cadeado que o celular do cliente gerou. A foto do dia só inclui
///         cadeados aprovados e não revogados. Por isso um comprovante válido também quer dizer "cliente
///         verificado pela gestora", sem mudar o circuito e sem pôr nome, CPF ou documento na blockchain:
///         a tabela "cliente -> cadeado" fica só com a gestora.
///
///         Troca de cadeado (celular perdido ou segredo vazado): a gestora revoga o cadeado antigo, o cliente
///         registra um novo no Cadeados (`trocarCadeado`) e a gestora aprova o novo. Um cadeado revogado nunca
///         volta a valer: a partir da foto seguinte, o segredo antigo não gera comprovante aceito. Não há troca
///         periódica por tempo, porque a criptografia não se desgasta com o uso.
/// @dev ADR 0028. Contrato à parte, para não republicar o Cadeados e o ValorCota na véspera da entrega.
///      Quem garante a regra "só aprovados na foto" é o snapshot, e quem confere é o `auditar-raiz`, que refaz a
///      foto lendo este contrato no bloco da foto.
contract AprovacaoGestora is AccessControl {
    /// Administra os papéis. É o papel administrador padrão do OpenZeppelin (0x00).
    bytes32 public constant ADMIN = DEFAULT_ADMIN_ROLE;
    /// A gestora: quem aprova e revoga cadeados.
    bytes32 public constant EMISSOR = keccak256("EMISSOR");

    enum Situacao {
        NUNCA,
        APROVADA,
        REVOGADA
    }

    ICadeadosRegistro public immutable cadeados;

    /// Situação de cada impressão. Uma vez revogada, fica revogada para sempre.
    mapping(bytes32 impressao => Situacao) public situacaoDe;

    event CadeadoAprovado(bytes32 indexed impressao);
    event CadeadoRevogado(bytes32 indexed impressao, string motivo);

    error EnderecoInvalido();
    error ListaVazia();
    error ImpressaoNaoRegistrada(bytes32 impressao);
    error JaAprovada(bytes32 impressao);
    error JaRevogada(bytes32 impressao);
    error NaoAprovada(bytes32 impressao);
    error MotivoVazio();

    constructor(address gestora, address cadeados_) {
        if (gestora == address(0) || cadeados_ == address(0)) revert EnderecoInvalido();
        cadeados = ICadeadosRegistro(cadeados_);
        _grantRole(ADMIN, gestora);
        _grantRole(EMISSOR, gestora);
    }

    /// @notice A gestora aprova cadeados já registrados no Cadeados. Se uma impressão da lista não puder ser
    ///         aprovada, nenhuma é.
    function aprovar(bytes32[] calldata impressoes) external onlyRole(EMISSOR) {
        if (impressoes.length == 0) revert ListaVazia();
        for (uint256 i = 0; i < impressoes.length; i++) {
            bytes32 impressao = impressoes[i];
            Situacao s = situacaoDe[impressao];
            if (s == Situacao.APROVADA) revert JaAprovada(impressao);
            if (s == Situacao.REVOGADA) revert JaRevogada(impressao);
            if (!cadeados.impressaoUsada(impressao)) revert ImpressaoNaoRegistrada(impressao);
            situacaoDe[impressao] = Situacao.APROVADA;
            emit CadeadoAprovado(impressao);
        }
    }

    /// @notice A gestora revoga um cadeado aprovado. O motivo é um código curto (ex.: CELULAR_PERDIDO), nunca
    ///         dado pessoal: ele fica público para sempre.
    function revogar(bytes32 impressao, string calldata motivo) external onlyRole(EMISSOR) {
        if (bytes(motivo).length == 0) revert MotivoVazio();
        if (situacaoDe[impressao] != Situacao.APROVADA) revert NaoAprovada(impressao);
        situacaoDe[impressao] = Situacao.REVOGADA;
        emit CadeadoRevogado(impressao, motivo);
    }

    /// @notice O cadeado está aprovado e não foi revogado. Nunca reverte.
    function aprovada(bytes32 impressao) external view returns (bool) {
        return situacaoDe[impressao] == Situacao.APROVADA;
    }
}
