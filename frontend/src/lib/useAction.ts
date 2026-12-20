import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { getErrorMessage } from './errors';

/**
 * A mutation with the feedback every action needs: a confirmation on success, the server's
 * reason on failure, and a refresh of the data it changed.
 */
export function useAction<TVariables = void, TResult = unknown>(options: {
  run: (variables: TVariables) => Promise<TResult>;
  success?: string | ((result: TResult) => string);
  failure?: string;
  invalidate?: QueryKey[];
  onDone?: (result: TResult) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: options.run,
    onSuccess: (result) => {
      options.invalidate?.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      if (options.success) toast.success(typeof options.success === 'function' ? options.success(result) : options.success);
      options.onDone?.(result);
    },
    onError: (error) => toast.error(getErrorMessage(error, options.failure)),
  });
}
