# Safe Mathematical Expression Grammar (`src/mathematics/expressionEngine.ts`)

ThaiGeo Studio parses all mathematical expressions using a hand-written deterministic tokenizer and recursive-descent parser that compiles to a typed AST (`src/mathematics/ast.ts`).

## Grammar (EBNF)

```ebnf
Expr       := AddExpr
AddExpr    := MulExpr (('+' | '-') MulExpr)*
MulExpr    := UnaryExpr (('*' | '/' | implicitMul) UnaryExpr)*
UnaryExpr  := ('+' | '-') UnaryExpr | PowExpr
PowExpr    := PostfixExpr ('^' UnaryExpr)?          (* Right-associative: 2^3^2 = 512; -2^2 = -4 *)
PostfixExpr:= Primary ('°')?                         (* Degree postfix converts x° -> x * pi / 180 *)
Primary    := NUMBER
            | IDENT '(' ArgList? ')'                 (* Allowed built-in or user-defined function *)
            | IDENT                                  (* Constant pi, π, e or document variable *)
            | '(' Expr ')'
```

## Precedence & Edge-Case Rules
- **Unary vs Power**: `-2^2 = -(2^2) = -4`, while `(-2)^2 = 4`.
- **Right-Associative Power**: `2^3^2 = 2^(3^2) = 512`, `2^-3 = 0.125`.
- **Implicit Multiplication**: Supported unambiguously for `2x`, `2(x+1)`, `2sin(x)`, `(x+1)(x-1)`.
- **Allowed Built-in Functions (17)**: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `sqrt`, `abs`, `ln`, `log`, `log10`, `exp`, `floor`, `ceil`, `round`, `min`, `max`.
- **Constants**: `pi`, `π`, `e`.
- **Domain Errors**: Division by zero, `sqrt(x < 0)`, `ln(x <= 0)`, `log10(x <= 0)`, `asin/acos(|x| > 1)`, and non-finite results return structured `{ ok: false, error }` values rather than `NaN` or uncaught exceptions.
