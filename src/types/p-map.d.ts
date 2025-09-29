declare module 'p-map' {
  type Mapper<Input, Output> = (
    input: Input,
    index: number
  ) => Promise<Output> | Output;

  interface Options {
    concurrency?: number;
    stopOnError?: boolean;
  }

  export default function pMap<Input, Output>(
    input: Iterable<Input> | readonly Input[],
    mapper: Mapper<Input, Output>,
    options?: Options
  ): Promise<Output[]>;
}
