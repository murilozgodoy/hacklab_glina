// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Valor FICTÍCIO da cota, por snapshot, do Hacklab Glina 2026, desafio D-5
/// @notice A gestora publica, para cada foto do dia (snapshot), o preço da cota em dólar e o câmbio de reais
///         por dólar. As fotos entram em fila, a partir da 1, sem buracos, como no Cadeados.
///         Correções ganham uma versão nova e o histórico nunca é apagado. Os valores são fictícios,
///         só para rede de teste. Preço publicado não é prova de lastro: é informação da gestora (selo amarelo).
/// @dev Seções 3.2, 4.5, 5.2, 6.1 e 6.3 do CLAUDE.md e ADRs 0006 e 0023.
///      Valores com 6 casas decimais: US$ 10,20 = 10_200_000 e R$ 5,00 por dólar = 5_000_000.
///      Eventos e funções de consulta são a interface lida pelo indexador e pelo site:
///      não mudar as assinaturas sem atualizar o CLAUDE.md e avisar o time.
contract ValorCota is AccessControl {
    /// Quem publica e corrige o valor, e concede ou revoga o próprio papel.
    /// É o papel administrador padrão do OpenZeppelin (0x00), como no CotaToken.
    bytes32 public constant ADMIN = DEFAULT_ADMIN_ROLE;

    struct Valor {
        uint256 precoCotaUSD6;
        uint256 cambioBRLporUSD6;
    }

    /// Data da foto (YYYY-MM-DD), gravada na publicação e mantida nas correções.
    mapping(uint64 snapshotId => string) private _dataISO;
    /// Última versão de cada snapshot. Zero quer dizer nada publicado.
    mapping(uint64 snapshotId => uint32) private _versaoAtual;
    /// Todas as versões, a partir de 1. Nenhuma é apagada nem reescrita.
    mapping(uint64 snapshotId => mapping(uint32 versao => Valor)) private _valores;
    /// Motivo da correção que criou cada versão, a partir da 2. A versão 1 é a publicação e não tem motivo.
    mapping(uint64 snapshotId => mapping(uint32 versao => string)) private _motivos;
    /// Última foto com valor publicado. Zero quer dizer nenhuma.
    uint64 private _ultimoSnapshot;

    // Eventos da seção 6.1. A versão começa em 1 e sobe a cada correção.
    event ValorPublicado(
        uint64 indexed snapshotId, uint32 versao, string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6
    );
    event ValorCorrigido(
        uint64 indexed snapshotId, uint32 versao, uint256 novoPrecoCotaUSD6, uint256 novoCambioBRLporUSD6, string motivo
    );

    /// Endereço zero no construtor. Mesmo nome e seletor do erro do CotaToken.
    error CarteiraInvalida();
    /// Já existe valor para este snapshot. Para mudar, use `corrigir`.
    error SnapshotJaPublicado(uint64 snapshotId);
    /// As fotos entram em fila: só a seguinte à última publicada é aceita. Vale para a foto 0 (reservada para
    /// "nenhuma foto") e para qualquer foto que pule a fila. Mesmo nome e seletor do erro do Cadeados.
    error SnapshotForaDeOrdem(uint64 snapshotId, uint64 esperado);
    /// Não há valor publicado para corrigir.
    error SnapshotNaoPublicado(uint64 snapshotId);
    /// Preço ou câmbio zero.
    error ValorZero();
    /// A data não está no formato YYYY-MM-DD ou não existe no calendário.
    error DataInvalida(string dataISO);
    /// Toda correção precisa dizer o motivo.
    error MotivoVazio();
    /// A correção repete a versão atual.
    error CorrecaoSemMudanca(uint64 snapshotId);

    constructor(address admin) {
        if (admin == address(0)) revert CarteiraInvalida();
        _grantRole(ADMIN, admin);
    }

    /// @notice Publica o valor da cota de um snapshot. Cria a versão 1. Cada snapshot é publicado uma vez só,
    ///         e em fila: só é aceito `snapshotId == ultimoSnapshot() + 1`.
    /// @dev Ordem das conferências: papel, snapshot já publicado, snapshot fora de ordem, valor, data.
    /// @param dataISO data da foto, exatamente "YYYY-MM-DD", que precisa existir no calendário.
    function publicar(uint64 snapshotId, string calldata dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)
        external
        onlyRole(ADMIN)
    {
        if (_versaoAtual[snapshotId] != 0) revert SnapshotJaPublicado(snapshotId);
        uint64 esperado = _ultimoSnapshot + 1;
        if (snapshotId != esperado) revert SnapshotForaDeOrdem(snapshotId, esperado);
        if (precoCotaUSD6 == 0 || cambioBRLporUSD6 == 0) revert ValorZero();
        if (!_dataValida(bytes(dataISO))) revert DataInvalida(dataISO);

        _dataISO[snapshotId] = dataISO;
        _versaoAtual[snapshotId] = 1;
        _ultimoSnapshot = snapshotId;
        _valores[snapshotId][1] = Valor(precoCotaUSD6, cambioBRLporUSD6);
        emit ValorPublicado(snapshotId, 1, dataISO, precoCotaUSD6, cambioBRLporUSD6);
    }

    /// @notice Corrige o valor de um snapshot já publicado, qualquer um da fila. Cria uma versão nova; as
    ///         anteriores continuam legíveis em `valorDe`. A data da foto não muda. O motivo é obrigatório
    ///         (correção auditável) e fica legível em `motivoDe`.
    function corrigir(
        uint64 snapshotId,
        uint256 novoPrecoCotaUSD6,
        uint256 novoCambioBRLporUSD6,
        string calldata motivo
    ) external onlyRole(ADMIN) {
        uint32 atual = _versaoAtual[snapshotId];
        if (atual == 0) revert SnapshotNaoPublicado(snapshotId);
        if (novoPrecoCotaUSD6 == 0 || novoCambioBRLporUSD6 == 0) revert ValorZero();
        if (bytes(motivo).length == 0) revert MotivoVazio();
        Valor storage anterior = _valores[snapshotId][atual];
        if (anterior.precoCotaUSD6 == novoPrecoCotaUSD6 && anterior.cambioBRLporUSD6 == novoCambioBRLporUSD6) {
            revert CorrecaoSemMudanca(snapshotId);
        }

        uint32 nova = atual + 1;
        _versaoAtual[snapshotId] = nova;
        _valores[snapshotId][nova] = Valor(novoPrecoCotaUSD6, novoCambioBRLporUSD6);
        _motivos[snapshotId][nova] = motivo;
        emit ValorCorrigido(snapshotId, nova, novoPrecoCotaUSD6, novoCambioBRLporUSD6, motivo);
    }

    /// @notice Última foto com valor publicado. Zero quer dizer nenhuma. As fotos de 1 até aqui têm valor.
    function ultimoSnapshot() external view returns (uint64) {
        return _ultimoSnapshot;
    }

    /// @notice Última versão do valor deste snapshot. Zero quer dizer nada publicado.
    function versaoAtual(uint64 snapshotId) external view returns (uint32) {
        return _versaoAtual[snapshotId];
    }

    /// @notice Valor de uma versão. Devolve zeros (e data vazia) se a versão não existe, inclusive a versão 0.
    ///         Nunca reverte.
    function valorDe(uint64 snapshotId, uint32 versao)
        external
        view
        returns (string memory dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)
    {
        if (versao == 0 || versao > _versaoAtual[snapshotId]) return ("", 0, 0);
        Valor storage v = _valores[snapshotId][versao];
        return (_dataISO[snapshotId], v.precoCotaUSD6, v.cambioBRLporUSD6);
    }

    /// @notice Motivo da correção que criou esta versão, igual ao do evento `ValorCorrigido`.
    ///         Devolve texto vazio para a versão 1 (a publicação original não é correção), para a versão 0 e
    ///         para versão ou snapshot que não existe. Nunca reverte.
    function motivoDe(uint64 snapshotId, uint32 versao) external view returns (string memory) {
        // Só o `corrigir` grava aqui, e sempre na versão nova (2 em diante) com motivo não vazio.
        // O que nunca foi gravado lê como texto vazio.
        return _motivos[snapshotId][versao];
    }

    /// @dev Exatamente "YYYY-MM-DD", só dígitos ASCII e hífens, e a data existe no calendário gregoriano
    ///      (mês de 1 a 12, dia de 1 até o fim do mês, 29 de fevereiro só em ano bissexto).
    function _dataValida(bytes calldata d) private pure returns (bool) {
        if (d.length != 10 || d[4] != "-" || d[7] != "-") return false;
        uint256 ano = 0;
        uint256 mes = 0;
        uint256 dia = 0;
        for (uint256 i = 0; i < 10; i++) {
            if (i == 4 || i == 7) continue;
            uint8 c = uint8(d[i]);
            if (c < 0x30 || c > 0x39) return false;
            uint256 digito = c - 0x30;
            if (i < 4) ano = ano * 10 + digito;
            else if (i < 7) mes = mes * 10 + digito;
            else dia = dia * 10 + digito;
        }
        if (mes < 1 || mes > 12 || dia < 1) return false;
        return dia <= _diasNoMes(ano, mes);
    }

    function _diasNoMes(uint256 ano, uint256 mes) private pure returns (uint256) {
        if (mes == 2) {
            bool bissexto = (ano % 4 == 0 && ano % 100 != 0) || ano % 400 == 0;
            return bissexto ? 29 : 28;
        }
        if (mes == 4 || mes == 6 || mes == 9 || mes == 11) return 30;
        return 31;
    }
}
