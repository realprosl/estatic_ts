// API pública de compiler/parser/ (#177): lo único que pueden importar las demás capas.
// Generado a partir de los imports reales; añade aquí lo que otra capa necesite.

export { AttributeKind, attributeKindName, EdgeRole, edgeRoleName, isCallableNodeKind, isExpressionNodeKind, NodeKind, nodeKindName, operatorMethodNames, parseAttributeKind, parseEdgeRole, parseNodeKind } from "./ast-schema";
export { AstAttribute, AstEdge, AstNode, copyNode, formatAst, nodeBegin, nodeEnd, ParseResult, ParserToken, parseTokens, setInferReturnTypes } from "./parser";
