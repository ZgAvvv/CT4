declare module 'bcryptjs' {
  export function hashSync(password: string, saltRounds: number): string;
  export function hash(password: string, saltRounds: number): Promise<string>;
  export function compareSync(password: string, hash: string): boolean;
  export function compare(password: string, hash: string): Promise<boolean>;
}
