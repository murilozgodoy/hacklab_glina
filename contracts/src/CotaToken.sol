// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Cota FICTÍCIA do Hacklab Glina 2026, desafio D-5
/// @notice Cota tokenizada de um fundo fictício, só para rede de teste. Não é investimento real.
/// @dev Seções 5.2 e 6.1 do CLAUDE.md. Os eventos próprios são a interface lida pelo indexador e pelo site:
///      não mudar as assinaturas sem atualizar o CLAUDE.md e avisar o time.
///      decimals = 6: 1 cota = 1_000_000 unidades mínimas.
contract CotaToken is ERC20, AccessControl {
    /// Quem concede e revoga os outros papéis. É o papel administrador padrão do OpenZeppelin (0x00).
    bytes32 public constant ADMIN = DEFAULT_ADMIN_ROLE;
    /// Quem cria cotas novas.
    bytes32 public constant EMISSOR = keccak256("EMISSOR");
    /// Quem bloqueia e desbloqueia carteiras.
    bytes32 public constant COMPLIANCE = keccak256("COMPLIANCE");

    /// Carteiras bloqueadas: não enviam, não recebem, não resgatam e não movem cotas de terceiros.
    mapping(address carteira => bool) public bloqueada;

    // Eventos da seção 6.1. Emissão e resgate também geram o Transfer padrão do ERC-20, na mesma transação,
    // logo antes do evento próprio.
    event Emissao(address indexed para, uint256 qtd, bytes32 refPagamento); // refPagamento = 0x0 se ausente
    event Bloqueio(address indexed carteira, string motivo);
    event Desbloqueio(address indexed carteira);
    event Resgate(address indexed carteira, uint256 qtd);

    error CarteiraBloqueada(address carteira);
    error CarteiraJaBloqueada(address carteira);
    error CarteiraNaoBloqueada(address carteira);
    error CarteiraInvalida();
    /// Movimento de valor zero (emissão, resgate, `transfer` ou `transferFrom`). Conferido em `_update`.
    error QuantidadeZero();

    constructor(address admin, address emissor, address compliance) ERC20("Cota FICTICIA D-5", "COTAFIC") {
        if (admin == address(0) || emissor == address(0) || compliance == address(0)) revert CarteiraInvalida();
        _grantRole(ADMIN, admin);
        _grantRole(EMISSOR, emissor);
        _grantRole(COMPLIANCE, compliance);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Cria `qtd` cotas para `para`. `refPagamento` liga a emissão a um pagamento informado pela gestora;
    ///         0x0 é aceito e aparece no site como "emissão sem referência" (anomalia). A blockchain não prova
    ///         que o pagamento aconteceu. `qtd` zero é recusada em `_update`.
    function emitir(address para, uint256 qtd, bytes32 refPagamento) external onlyRole(EMISSOR) {
        _mint(para, qtd);
        emit Emissao(para, qtd, refPagamento);
    }

    /// @notice Bloqueia a carteira. O motivo pode vir vazio; o site mostra "motivo não informado".
    function bloquear(address carteira, string calldata motivo) external onlyRole(COMPLIANCE) {
        if (carteira == address(0)) revert CarteiraInvalida();
        if (bloqueada[carteira]) revert CarteiraJaBloqueada(carteira);
        bloqueada[carteira] = true;
        emit Bloqueio(carteira, motivo);
    }

    function desbloquear(address carteira) external onlyRole(COMPLIANCE) {
        if (!bloqueada[carteira]) revert CarteiraNaoBloqueada(carteira);
        bloqueada[carteira] = false;
        emit Desbloqueio(carteira);
    }

    /// @notice O dono resgata (queima) as próprias cotas. `qtd` zero é recusada em `_update`.
    function resgatar(uint256 qtd) external {
        _burn(_msgSender(), qtd);
        emit Resgate(_msgSender(), qtd);
    }

    /// @dev Quem está bloqueado também não move cotas de outra pessoa com `transferFrom`.
    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        if (bloqueada[_msgSender()]) revert CarteiraBloqueada(_msgSender());
        return super.transferFrom(from, to, value);
    }

    /// @notice Todo movimento de valor zero é recusado com `QuantidadeZero`: emissão, resgate, `transfer` e
    ///         `transferFrom`.
    /// @dev Ponto único por onde passam emissão, transferência e resgate no ERC-20 do OpenZeppelin 5.
    ///
    ///      Ordem das conferências: primeiro o bloqueio, depois o valor. Assim a carteira bloqueada recebe sempre
    ///      `CarteiraBloqueada`, com qualquer valor. O bloqueio vale para quem envia e para quem recebe. O endereço
    ///      zero nunca está bloqueado (`bloquear` recusa), então emissão e queima só param se a outra ponta
    ///      estiver bloqueada.
    ///
    ///      DESVIO PROPOSITAL DO EIP-20. A norma diz que "transfers of 0 values MUST be treated as normal
    ///      transfers and fire the Transfer event". Aqui não: um `transferFrom(vitima, x, 0)` não precisa de
    ///      permissão (allowance) e um `transfer(vitima, 0)` não precisa de saldo, então qualquer pessoa gravaria
    ///      um `Transfer` de 0 no histórico de outra carteira, e o site mostraria isso como evento comprovado.
    ///      Quem não tem cotas só consegue mover zero; recusando zero, só mexe no histórico de uma carteira quem
    ///      tem cotas ou permissão dela. Integrações que dependem de transferência de 0 não funcionam com este
    ///      contrato.
    function _update(address from, address to, uint256 value) internal override {
        if (bloqueada[from]) revert CarteiraBloqueada(from);
        if (bloqueada[to]) revert CarteiraBloqueada(to);
        if (value == 0) revert QuantidadeZero();
        super._update(from, to, value);
    }
}
