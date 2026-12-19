import { GraphQLScalarType, Kind } from 'graphql';

export const DateTime = new GraphQLScalarType({
  name: 'DateTime',
  description: 'An ISO-8601 timestamp with timezone information.',
  serialize(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.valueOf())) {
      throw new TypeError('DateTime cannot represent an invalid date.');
    }
    return date.toISOString();
  },
  parseValue(value) {
    const date = new Date(value);
    if (Number.isNaN(date.valueOf())) {
      throw new TypeError('DateTime cannot represent an invalid date.');
    }
    return date;
  },
  parseLiteral(ast) {
    if (ast.kind !== Kind.STRING) {
      throw new TypeError('DateTime literals must be strings.');
    }
    const date = new Date(ast.value);
    if (Number.isNaN(date.valueOf())) {
      throw new TypeError('DateTime cannot represent an invalid date.');
    }
    return date;
  },
});
