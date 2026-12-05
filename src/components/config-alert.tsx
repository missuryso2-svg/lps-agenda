import { TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function ConfigAlert({ className }: { className?: string }) {
  return (
    <Alert className={className ?? "border-gold/35 bg-gold-soft/60 p-4"}>
      <TriangleAlert className="text-gold" />
      <AlertTitle>Serviço temporariamente indisponível</AlertTitle>
      <AlertDescription>
        Tente novamente em instantes. Se o problema continuar, fale com o atendimento.
      </AlertDescription>
    </Alert>
  );
}
